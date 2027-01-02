/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { FocusOrigin } from "@angular/cdk/a11y";
import { GitHubNames } from "@noldova/git.github.protocol";
import { CheckState, MergeMethod, type MergeRule, MergeRuleKind, PullRequestAction, PullRequestBlock, ReferenceState,
  ReviewDecision } from "@noldova/git.hosting.protocol";
import { GitNames } from "@noldova/git.protocol";
import { type AnsweredFlag, ApiKeyVendor, ApprovalKind, ApprovalOutcome, ApprovalRefusal, ApprovalScope, ApprovalStatus, AuthStatus,
  AutomationEventKind, AutomationRepeat, type AutomationRun, AutomationRunState, type AutomationTime, type ChatWork, DetailKind, type FilesNotPutBack, MessageDelivery,
  type OrganizationTarget, SteerHold, LinkTargetKind, MessageStatus, MethodName, ModelNames,
  type NodeType, type NotPutBackNotice, PermissionRisk, type PersonFlag,
  PlanStepStatus as ReplyPlanStepStatus, PlanWindowName, type ProviderKindInstallation, ProviderModel, ProviderUse, ReplyPanel, Resources as ProtocolResources,
  SharedMcpSetting, SharedMcpTransport, SharedMcpVariableSource, SubAgentStatus, TextCut, UnusedFilesKind, UsageResetAnswer,
  type WaitingNotice, WaitingNoticeKind, WorkOutcome, type WorkResult } from "@noldova/teamrun.protocol";
import { TerminalShellKind } from "@noldova/terminal.window";
import { type IconName, PlanStepStatus, ToolCallStatus } from "@noldova/ui.components.angular";

import { BrowserStepPhase } from "./app/enums/browser-step-phase";
import { ChatAction } from "./app/enums/chat-action";
import { ImageOpenMode } from "./app/enums/image-open-mode";
import { OrganizationCardField } from "./app/enums/organization-card-field";
import { StepCategory } from "./app/enums/step-category";
import { TeammateStatus } from "./app/enums/teammate-status";
import { TeammateStopReason } from "./app/enums/teammate-stop-reason";
import type { AskedMessage } from "./app/models/asked-message";
import { BrowserStepWords } from "./app/models/browser-step-words";
import { CiLabel } from "./app/models/ci-label";
import { GrantColumnShares } from "./app/models/grant-column-shares";
import { LowRiskReadWords } from "./app/models/low-risk-read-words";
import { PanStep } from "./app/models/pan-step";
import type { ProviderRemovalLine } from "./app/models/provider-removal-line";
import type { PullRequestQuestion } from "./app/models/pull-request-question";
import { RelativeTimeUnit } from "./app/models/relative-time-unit";
import { TeammateColumnShares } from "./app/models/teammate-column-shares";
import { ToolStepWords } from "./app/models/tool-step-words";
import type { WakeEnding } from "./app/models/wake-ending";
import type { ProviderAction } from "./app/types/provider-action";

export class Resources {
  public static readonly removeFromQueueLabel: string = "Remove from queue";
  public static readonly workRunning: string = "Running";
  public static readonly workWaits: string = " · waiting";
  public static readonly workSteers: string = " · steering";
  public static readonly steeringNote: string = "Goes in as soon as the running reply can take it";
  public static readonly waitingNamesShown: number = 2;
  public static readonly workEmptyReply: string = "Empty reply";
  public static readonly foldersField: string = "folders";
  public static readonly absolutePathPattern: RegExp = /^(?:\/|[A-Za-z]:\/)/u;
  public static readonly lastSlashPattern: RegExp = /\/$/u;
  public static readonly headingSelector: string = ".sent-toggle";
  public static readonly nameTextClass: string = "name-text";
  public static readonly inlineRowClass: string = "inline";
  public static readonly columnRowClass: string = "nol-teamrun-column";
  public static readonly fromPersonRowClass: string = "from-person";
  public static readonly ownWordsRowClass: string = "own-words";
  public static readonly emptyReplyShownRowClass: string = "empty-reply-shown";
  public static readonly blankRowClass: string = "blank";
  public static readonly followsTextRowClass: string = "follows-text";
  public static readonly isFollowedRowClass: string = "is-followed";
  public static readonly nameOnlyRowClass: string = "name-only";
  public static readonly inWorkLineRowClass: string = "in-work-line";
  public static readonly endsFoldedRowClass: string = "ends-folded";
  public static readonly holdsToolsOnlyRowClass: string = "holds-tools-only";
  public static readonly endsPartRowClass: string = "ends-part";
  public static readonly nameActiveRowClass: string = "name-active";
  public static readonly waitsForTurnRowClass: string = "waits-for-turn";
  public static readonly foldsLineRowClass: string = "folds-line";
  public static readonly yieldsButtonsRowClass: string = "yields-buttons";
  public static readonly yieldsTimeRowClass: string = "yields-time";
  public static readonly lastRowRowClass: string = "last-row";
  public static readonly afterLineRowClass: string = "after-line";
  public static readonly afterWorkRowClass: string = "after-work";
  public static readonly beforeWorkRowClass: string = "before-work";
  public static readonly beforeWaitingRowClass: string = "before-waiting";
  public static readonly beforeOwnLineRowClass: string = "before-own-line";
  public static readonly beforeBoxRowClass: string = "before-box";
  public static readonly classSeparator: string = " ";
  public static readonly shapeSeparator: string = "|";
  public static readonly nameTextSelector: string = ".name-text";
  public static readonly lightTimeSelector: string = ".nol-message-time";
  public static readonly lightStatsSelector: string = ".stats-button:not(.nol-icon-button)";
  public static readonly lightStatsMeasuredSelector: string = "[style*='--nol-teamrun-stats-width:']";
  public static readonly lightLabelSelector: string = ".nol-message-label";
  public static readonly lightCopySelector: string = ".nol-message-copy";
  public static readonly lightTextSelector: string = ".nol-markdown-blocks";
  public static readonly lightFilesTitleSelector: string = "nol-teamrun-edited-files .title";
  public static readonly lightFilesAddedSelector: string = "nol-teamrun-edited-files .totals .added";
  public static readonly lightFilesRemovedSelector: string = "nol-teamrun-edited-files .totals .removed";
  public static readonly lightErrorSelector: string = ".reply-error-text";
  public static readonly lightOutcomeSelector: string = ".nol-message-part-line > .activity-label";
  public static readonly lightToggleSelector: string = ".name-work .activity-toggle";
  public static readonly lightWorkedSelector: string = ".name-fit";
  public static readonly lightMinimumSelector: string = ".name-minimum > span";
  public static readonly lightLeftAttributes: readonly string[] = ["id", "aria-labelledby", "aria-controls", "aria-describedby", "data-nol-fills-above"];
  public static readonly lightLeftClass: string = "nol-markdown-gradual";
  public static readonly dateTimeAttribute: string = "datetime";
  public static readonly labelAttribute: string = "aria-label";
  public static readonly workedAttribute: string = "data-worked";
  public static readonly wordsAttribute: string = "data-words";
  public static readonly lightRoomMargin: number = 1;
  public static readonly lightCopyLimit: number = 64;
  public static readonly scrollInputEvents: readonly string[] = ["wheel", "pointerdown", "keydown"];
  public static readonly lightCodeHeight: number = 32;
  public static readonly editsInput: string = "edits";
  public static readonly chatIdInput: string = "chatId";
  public static readonly messageIdInput: string = "messageId";
  public static readonly writerInput: string = "writer";
  public static readonly workInput: string = "work";
  public static readonly timeInput: string = "time";
  public static readonly headingWordsSelector: string = ".work-fixed";
  public static readonly workerWordsSelector: string = ".work-worker .work-fixed";
  public static readonly namesLeftOutAttribute: string = "data-names-left-out";
  public static readonly timeWrappedAttribute: string = "data-time-wrapped";
  public static readonly countLeftOutAttribute: string = "data-count-left-out";
  public static readonly workBelowAttribute: string = "data-work-below";
  public static readonly workLiveProperty: string = "--nol-teamrun-work-live";
  public static readonly timeWordsSelector: string = ":is(.work-count, .work-last) .work-fixed";
  public static readonly groupedFrom: string = " from ";
  public static readonly cutNamesLineSelector: string = ".work-head, .activity-line";
  public static readonly cutNamesRowSelector: string = "nol-teamrun-work-line, nol-teamrun-history-message";
  public static readonly markdownImageHolderSelector: string = ".nol-markdown-paragraph, .nol-markdown-item, td, th";
  public static readonly markdownCellSelector: string = "td, th";
  public static readonly markdownImageSelector: string = ".nol-markdown-image";
  public static readonly flashedEntrySelector: string = ".work-entry-flashed";
  public static readonly workAddressPattern: RegExp = /^\s*(?:@[\p{L}\p{N}_-]+[,:]?\s*)+/u;
  public static readonly workBackgroundCommand: string = "Background task";
  public static readonly workFailedWord: string = "Failed";
  public static readonly workRowSelector: string = ".work-row";
  public static readonly loneStepAttribute: string = "data-lone-step";
  public static readonly loneStepSelector: string = "[data-lone-step]";
  public static readonly stepContentSelector: string = ":is(.work-message, .call-body)";
  public static readonly workSpacePattern: RegExp = /\s+/gu;
  public static readonly workSubAgent: string = "Sub-agent";
  public static readonly workWordsRead: number = 600;
  public static readonly workWordsShown: number = 220;
  public static readonly workDurationPattern: RegExp = / for (.+)$/u;
  public static readonly callTitleSelector: string = ".call-title";
  public static readonly callArrowSelector: string = ".call-arrow";
  public static readonly callSelector: string = ".call";
  public static readonly callRowSelector: string = ".call-row";
  public static readonly callRoomSelector: string = ".call-said";
  public static readonly runRoomSelector: string = ".nol-message-part";
  public static readonly workRoomSelector: string = ".work-said";
  public static readonly runArrowSelector: string = ".run-chevron";
  public static readonly workArrowSelector: string = ".work-arrow";
  public static readonly liveStepTitleSelector: string = ".activity-step-title";
  public static readonly singleRunSelector: string = "[data-run]";
  public static readonly secondClickMilliseconds: number = 250;
  public static readonly resizesRowSelector: string = "[data-nol-resizes-row]";
  public static readonly textControlSelector: string = "a, button, input, pre, summary, [role=button], .nol-markdown-mention, nol-code-block";
  public static readonly rawOutputSelector: string = ".nol-tool-call-output";
  public static readonly cutNamesMark: string = "…";
  public static readonly cutNamesSlack: number = 0.02;
  public static readonly cutRestPattern: RegExp = /(?<=^\s*\S).+$/su;
  public static readonly statsRowSelector: string = "nol-message, nol-teamrun-work-line";
  public static readonly statsWidthProperty: string = "--nol-teamrun-stats-width";
  public static readonly waitingFootProperty: string = "--nol-teamrun-waiting-foot";
  public static readonly waitingListSelector: string = ".nol-teamrun-waiting";
  public static readonly aboveMessageBoxSelector: string =
    "nol-teamrun-person-flags, nol-teamrun-waiting-messages, nol-teamrun-not-put-back, nol-teamrun-archived-note";
  public static readonly aboveMessageBoxProperty: string = "--nol-teamrun-above-message-box";
  public static readonly rowStartRowSelector: string = ".nol-message-header";
  public static readonly rowStartClass: string = "starts-row";
  public static readonly rowStartShiftProperty: string = "--nol-teamrun-row-start-shift";
  public static readonly nameWorkDot: string = "·";
  public static readonly stepExitPattern: RegExp = /^Exited with code (-?\d+)$/u;
  public static readonly workStepEndings: Readonly<Record<ToolCallStatus, string>> = {
    [ToolCallStatus.Pending]: "Running", [ToolCallStatus.Running]: "Running", [ToolCallStatus.Succeeded]: "Done", [ToolCallStatus.Failed]: "Failed", [ToolCallStatus.Cancelled]: "Stopped",
    [ToolCallStatus.Denied]: "Denied", [ToolCallStatus.AwaitingPermission]: "Waiting for you", [ToolCallStatus.AwaitingAnswer]: "Waiting for you"
  };
  public static readonly stepEndedLabels: Readonly<Record<ToolCallStatus, string>> = {
    [ToolCallStatus.Pending]: "Queued", [ToolCallStatus.AwaitingPermission]: "Waiting for permission", [ToolCallStatus.AwaitingAnswer]: "Waiting for your answer",
    [ToolCallStatus.Running]: "Running", [ToolCallStatus.Succeeded]: "Done", [ToolCallStatus.Failed]: "Failed", [ToolCallStatus.Cancelled]: "Cancelled",
    [ToolCallStatus.Denied]: "Denied"
  };
  public static readonly stepEndedKeyPrefix: string = "nol-tool-call-ended-";
  public static readonly moduleId: string = "teamrun";
  public static readonly nameSeparator: string = ".";
  public static readonly lineSeparator: string = "\n";
  public static readonly leadingLineSeparators: RegExp = /^\n+/u;
  public static readonly flagQuoteStart: string = "> ";
  public static readonly ellipsis: string = "…";
  public static readonly keptTitleLimit: number = 200;
  public static readonly recentCount: number = 5;
  public static readonly messagePageSize: number = 50;
  public static readonly historyReadsAtOnce: number = 1;
  public static readonly historyReadPatienceMilliseconds: number = 200;
  public static readonly openingReadPatienceMilliseconds: number = 800;
  public static readonly checksReadPatienceMilliseconds: number = 400;
  public static readonly checkedFilesReadIntervalMilliseconds: number = 30_000;
  public static readonly workChangedAgain: string = "The files changed again just now, so nothing is accepted yet.";
  public static readonly slowSendMilliseconds: number = 1_000;
  public static readonly loadedContentLength: number = 64 * 1024 * 1024;
  public static readonly stepTextLimit: number = 16 * 1024 * 1024;
  public static readonly stepTextTarget: number = 12 * 1024 * 1024;
  public static readonly stepTextDelayMilliseconds: number = 1_000;
  public static readonly failureWithoutError: string = "no error given";
  public static readonly outputShownLength: number = 4 * 1024 * 1024;
  public static readonly searchLimit: number = 20;
  public static readonly searchSpace: string = " ";
  public static readonly searchBoundary: RegExp = /[ \r\n]/u;
  public static readonly searchDelayMilliseconds: number = 150;
  public static readonly abortEvent: string = "abort";
  public static readonly newConversationTitle: string = "New chat";
  public static readonly titleModelSetting: string = "teamrun.titleModel";
  public static readonly titleModelSameAsChat: string = "Same as the chat";
  public static readonly titleModelSeparator: string = "/";
  public static readonly kindsUnavailable: string = "The provider types couldn't be loaded, so no reply can start.";
  public static readonly retryLabel: string = "Retry";
  public static readonly kindsUnavailableForProviders: string = "The provider types couldn't be loaded, so providers can't be edited or checked.";
  public static readonly kindsUnavailableForMcpServers: string = "The provider types couldn't be loaded, so their MCP servers can't be shown.";
  public static readonly kindsUnavailableForAbilities: string = "The provider types couldn't be loaded, so their abilities can't be shown.";
  public static readonly signInKindsNotRead: string = "The provider types couldn't be read again, so the sign-in didn't start.";
  public static readonly signOutKindsNotRead: string = "The provider types couldn't be read again, so the sign-out didn't start.";
  public static readonly nullKind: string = "null";
  public static readonly modelCatalogUnavailable: string = "Models could not be refreshed. Previously loaded choices are kept.";
  public static readonly errorArgumentsField: string = "arguments";
  public static readonly modelCatalogLifetime: number = 300_000;
  public static readonly draftSaveInterval: number = 500;
  public static readonly draftCloseTimeout: number = 1500;
  public static readonly typingSettleTime: number = 2000;
  public static readonly draftSaveIntervalToken: string = "teamrun.draftSaveInterval";
  public static readonly maximumModelCatalogs: number = 20;
  public static readonly chatGitRepositoriesStorageKey: string = "teamrun.chatGitRepositories";
  public static readonly dismissedCheckpointNotesStorageKey: string = "teamrun.dismissedCheckpointNotes";
  public static readonly maximumDismissedCheckpointNotes: number = 200;
  public static readonly maximumShownImages: number = 4;
  public static readonly pageHideEvent: string = "pagehide";
  public static readonly keptComposerDraftsStorageKey: string = "teamrun.keptComposerDrafts";
  public static readonly recipientsDraftKeyPattern: RegExp = /^organization:([^:]*):([^:]*)$/u;
  public static readonly keptDraftTextField: string = "text";
  public static readonly keptDraftFilesField: string = "files";
  public static readonly keptMessageChatField: string = "chat";
  public static readonly keptMessageFlagsField: string = "flags";
  public static readonly keptMessageHeldField: string = "held";
  public static readonly keptMessageRevisionField: string = "revision";
  public static readonly keptMessageWriteField: string = "write";
  public static readonly kindField: string = "kind";
  public static readonly modelField: string = "model";
  public static readonly effortField: string = "effort";
  public static readonly speedField: string = "speed";
  public static readonly titleSeparator: string = " · ";
  public static readonly factSeparator: string = " ·\u00a0";
  public static readonly subscriptionSeparator: string = " ·\u00a0";
  public static readonly teamRunLabel: string = "TeamRun";
  public static readonly thisComputerLabel: string = "This computer";
  public static readonly binaryMediaType: string = "application/octet-stream";
  public static readonly pastedTextMediaType: string = "text/plain";
  public static readonly pastedTextName: string = "pasted.txt";
  public static readonly pastedPictureName: string = "image.png";
  public static readonly dataUrlSeparator: string = ",";
  public static readonly dataUrlStart: string = "data:";
  public static readonly enterKey: string = "Enter";
  public static readonly expandedAttribute: string = "aria-expanded";
  public static readonly trueValue: string = "true";
  public static readonly filesTransferType: string = "Files";
  public static readonly composerLabel: string = "Message";
  public static readonly composerPlaceholder: string = "Describe the work…";
  public static readonly mentionListLabel: string = "Teammates";
  public static readonly conversationMembersLabel: string = "Chat members";
  public static readonly otherTeammatesLabel: string = "Other teammates";
  public static readonly addMemberLabel: string = "Add chat member";
  public static readonly sessionCompactedSummaryLabel: string = "TeamRun's summary";
  public static readonly closingFullStopPattern: RegExp = /\.$/u;
  public static readonly resetSessionLabel: string = "Reset session";
  public static readonly removeMemberLabel: string = "Remove from chat";
  public static readonly chatSettingsLabel: string = "Model and effort";
  public static readonly chatModelGroupLabel: string = "Model in this chat";
  public static readonly chatEffortGroupLabel: string = "Effort in this chat";
  public static readonly chatSpeedGroupLabel: string = "Speed in this chat";
  public static readonly modelValueName: string = "model";
  public static readonly effortValueName: string = "effort";
  public static readonly speedValueName: string = "speed";
  public static readonly noTeammatesToAdd: string = "No teammates yet";
  public static readonly attachmentsLabel: string = "Attachments";
  public static readonly addFilesLabel: string = "Add files";
  public static readonly removeAttachmentLabel: string = "Remove attachment";
  public static readonly attachmentLimitExceeded: string = "Attach up to 10 files: 10 MiB per image and 100 MiB per file.";
  public static readonly attachmentReadFailed: string = "The attachment could not be read. Try adding it again.";
  public static readonly attachmentLinkRefused: string = "The attachment can't be kept: the attachments folder, or a folder or file in it, is reached through a link to a network share or a device, or one TeamRun can't read. Replace that link with a folder on this computer, then send again.";
  public static readonly draftNotSaved: string = "The unsent message could not be saved.";
  public static readonly draftStale: string = "Another window changed the unsent message since this one read it.";
  public static readonly draftStillLoading: string = "It is still loading.";
  public static readonly draftStillSaving: string = "Saving takes longer than usual.";
  public static readonly draftUnreadable: string = "The unsent message could not be read, so what is written here is not kept.";
  public static readonly modelImagesUnsupported: string = "No one in this chat takes images.";
  public static readonly previewLoadFailed: string = "The preview could not be loaded.";
  public static readonly chatPermissionsLabel: string = "Permissions in this chat";
  public static readonly toolsFollowMode: string = "TeamRun's own tools follow this mode.";
  public static readonly planFirstLabel: string = "Plan first";
  public static readonly chatPlanFirstLabel: string = "Plan first for this chat";
  public static readonly planFirstDescription: string = "Plans for your approval before it changes anything.";
  public static readonly pickerLabel: string = "Model and effort";
  public static readonly permissionsAndPickerLabel: string = "Permissions, model and effort";
  public static readonly kindLabel: string = "Provider type";
  public static readonly providerLabel: string = "Provider";
  public static readonly modelLabel: string = "Model";
  public static readonly effortLabel: string = "Effort";
  public static readonly defaultTeammateLabel: string = "Default";
  public static readonly unavailableProviderLabel: string = "Saved provider unavailable";
  public static readonly loadingModelsLabel: string = "Loading models…";
  public static readonly providerDefaultModel: string = "Default model";
  public static readonly modelDefaultEffort: string = "Model default";
  public static readonly modelDefaultSpeed: string = "Model default";
  public static readonly speedLabel: string = "Speed";
  public static readonly contextWindowLabel: string = "Context window";
  public static readonly defaultContextWindow: string = "Default";
  public static readonly customContextWindowValue: string = "custom";
  public static readonly customContextWindowOption: string = "Custom…";
  public static readonly changeEffortAction: string = "change effort";
  public static readonly changeSpeedAction: string = "change speed";
  public static readonly changeContextWindowAction: string = "change the context window";
  public static readonly planFirstAction: string = "plan first";
  public static readonly useReadOnlyModeAction: string = "use a read-only mode";
  public static readonly useUnrestrictedModeAction: string = "use an unrestricted mode";
  public static readonly readOnlyModeLabel: string = "Read-only";
  public static readonly unrestrictedModeLabel: string = "Unrestricted";
  public static readonly modeHintId: string = "nol-teamrun-mode-hint";
  public static readonly signOutAction: string = "sign out here";
  public static readonly stopSubAgentAction: string = "stop one sub-agent";
  public static readonly kindRefusalId: string = "nol-teamrun-kind-refusal";
  public static readonly customContextWindowLabel: string = "Context window size";
  public static readonly contextWindowNextMessage: string = "A change applies from the teammate's next message.";
  public static readonly recommendedEffortTag: string = "Recommended";
  public static readonly permissionModeLabel: string = "Permission mode";
  public static readonly automationsTitle: string = `${ProtocolResources.automationsWord.charAt(0).toUpperCase()}${ProtocolResources.automationsWord.slice(1)}`;
  public static readonly automationsHint: string = "A teammate starts work by itself while TeamRun is open.";
  public static readonly automationsHeldNote: string = "Nothing starts now, because all are stopped.";
  public static readonly automationsHoldUnsavedNote: string = `${Resources.automationsHeldNote} TeamRun couldn't save this yet and keeps trying.`;
  public static readonly automationsHoldLostOnCloseNote: string = `${Resources.automationsHeldNote} TeamRun couldn't save this and keeps trying. `
    + "If you close TeamRun now, the automations may run again at the next start.";
  public static readonly automationsHoldUnknownNote: string = "Nothing starts now, because TeamRun couldn't read whether all are stopped. It keeps trying.";
  public static readonly automationsAgentsStoppedNote: string = "Nothing runs now, because agents are stopped.";
  public static readonly automationsStateSentences: readonly string[] = [Resources.automationsHint, Resources.automationsHeldNote,
    Resources.automationsHoldUnsavedNote, Resources.automationsHoldLostOnCloseNote, Resources.automationsHoldUnknownNote,
    Resources.automationsAgentsStoppedNote];
  public static readonly noAutomations: string = `No ${ProtocolResources.automationsWord} yet`;
  public static readonly addAutomationLabel: string = `Add ${ProtocolResources.automationWord}`;
  public static readonly editAutomationLabel: string = `Edit ${ProtocolResources.automationWord}`;
  public static readonly deleteAutomationLabel: string = `Delete ${ProtocolResources.automationWord}`;
  public static readonly runAutomationLabel: string = "Run now";
  public static readonly runAutomationIcon: IconName = "play_arrow";
  public static readonly stopAutomationLabel: string = "Stop";
  public static readonly stopAutomationsLabel: string = "Stop all";
  public static readonly resumeAutomationsLabel: string = "Resume";
  public static readonly automationNameLabel: string = "Name";
  public static readonly automationTeammateLabel: string = "Teammate";
  public static readonly automationProjectLabel: string = "Project";
  public static readonly automationNoProjectLabel: string = "No project";
  public static readonly automationTextLabel: string = "What to do";
  public static readonly automationStartsLabel: string = "Starts";
  public static readonly automationTimeLabel: string = "Time";
  public static readonly automationDateLabel: string = "Date";
  public static readonly automationHoursLabel: string = "Hours between runs";
  public static readonly automationDaysLabel: string = "Weekdays";
  public static readonly automationRepeatLabel: string = "Repeat";
  public static readonly automationAtTimeLabel: string = "At a time";
  public static readonly automationOnGitHubLabel: string = "When something happens on GitHub";
  public static readonly automationEventLabel: string = "What happens";
  public static readonly automationRepositoryLabel: string = "Repository";
  public static readonly automationRepositoryPlaceholder: string = "owner/name";
  public static readonly automationOnlyMineLabel: string = "Only on what I opened";
  public static readonly automationGitHubHint: string = "Only people who can write to the repository start it. Your own comments start nothing.";
  public static readonly automationChatLabel: string = "Chat";
  public static readonly automationOwnChatLabel: string = "Its own chat";
  public static readonly automationOwnChatHint: string = "Each run starts afresh there and doesn't remember the earlier ones.";
  public static readonly automationOtherChatHint: string = "Each run goes on with that chat.";
  public static readonly automationModeHint: string = "Never more than the teammate has. What needs your permission waits for you.";
  public static readonly automationModeHeld: string = "The mode can't be changed until the teammate's chats are read.";
  public static readonly automationUnrestrictedWarning: string =
    "In this mode the teammate changes files and runs commands without asking, also while you are away.";
  public static readonly automationUnknownModeWarning: string =
    "TeamRun doesn't know what this mode allows. The teammate may change files and run commands without asking, also while you are away.";
  public static readonly automationRunsUnasked: string = "Runs without asking";
  public static readonly automationMayRunUnasked: string = "May run without asking";
  public static readonly automationTextMissing: string = "Say what the teammate should do.";
  public static readonly automationNameMissing: string = "Give it a name.";
  public static readonly automationTeammateMissing: string = "Add a teammate first.";
  public static readonly automationTeammateUnchosen: string = "Choose a teammate.";
  public static readonly automationChatsUnread: string = "The teammate's chats couldn't be read. Close this and open it again to try once more.";
  public static readonly automationDateMissing: string = "Choose a date.";
  public static readonly automationDatePassed: string = "Choose a date and time still ahead.";
  public static readonly automationTimeMissing: string = "Choose a time.";
  public static readonly automationDaysMissing: string = "Choose at least one day.";
  public static readonly automationHoursWrong: string = "Enter a whole number from 1 to 168.";
  public static readonly automationRepositoryMissing: string = "Enter the repository, such as owner/name.";
  public static readonly automationProblemSelector: string =
    "[aria-invalid='true'], [role='group'][aria-describedby] button, nol-select:has(~ .nol-teamrun-automation-problem) button:not(:disabled)";
  public static readonly automationOffLabel: string = "Off";
  public static readonly automationOnTimeLabel: string = "On time";
  public static readonly automationWaitsLabel: string = "Waits for your answer";
  public static readonly automationAvatar: string = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='-340 -1300 1640 1640'%3E"
    + "%3Cstyle%3Epath{fill:%231d4ed8}@media(prefers-color-scheme:dark){path{fill:%23bfdbfe}}%3C/style%3E%3Cpath d='M200-80q-33 0-56.5-23.5T120-160v-560"
    + "q0-33 23.5-56.5T200-800h40v-80h80v80h320v-80h80v80h40q33 0 56.5 23.5T840-720v240h-80v-80H200v400h280v80H200ZM760 0q-73 0-127.5-45.5T564-160h62"
    + "q13 44 49.5 72T760-60q58 0 99-41t41-99q0-58-41-99t-99-41q-29 0-54 10.5T662-300h58v60H560v-160h60v57q27-26 63-41.5t77-15.5q83 0 141.5 58.5T960-200"
    + "q0 83-58.5 141.5T760 0ZM200-640h560v-80H200v80Z'/%3E%3C/svg%3E";
  public static readonly automationDefaultTime: string = "09:00";
  public static readonly automationDefaultHours: number = 4;
  public static readonly automationAttribute: string = "data-automation";
  public static readonly automationClockInterval: number = 30_000;
  public static readonly automationWorkDays: readonly number[] = [1, 2, 3, 4, 5];
  public static readonly automationWeek: readonly number[] = [1, 2, 3, 4, 5, 6, 0];
  public static readonly automationDayNames: readonly string[] = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  public static readonly automationNextRoom: number = 48;
  public static readonly automationLastRoom: number = 36;
  public static readonly automationTimeGroupLabel: string = "At a set time";
  public static readonly automationRunsLabel: string = "Runs";
  public static readonly automationWaitsInside: string = "Something in here waits for you";
  public static readonly automationFailedInside: string = "Something in here failed or turned itself off";
  public static readonly automationIdArgument: string = "automationId";
  public static readonly todayLabel: string = "Today";
  public static readonly todayWord: string = "today";
  public static readonly tomorrowWord: string = "tomorrow";
  public static readonly automationEveryOpening: string = "Every";
  public static readonly automationOnceOpening: string = "Once, on";
  public static readonly automationAtOpening: string = "At";
  public static readonly automationWhenOpening: string = "When";
  public static readonly automationSentenceEnd: string = "does this:";
  public static readonly automationSomeTeammate: string = "a teammate";
  public static readonly automationSomeRepository: string = "a repository";
  public static readonly automationSomeTime: string = "a time you choose";
  public static readonly automationDayFullNames: readonly string[] = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  public static readonly automationOwnEventLabels: Readonly<Record<AutomationEventKind, string>> = {
    [AutomationEventKind.CheckFailed]: "A check fails on your pull requests",
    [AutomationEventKind.CheckPassed]: "All checks pass on your pull requests",
    [AutomationEventKind.PullRequestOpened]: "You open a pull request",
    [AutomationEventKind.IssueOpened]: "You open an issue",
    [AutomationEventKind.Commented]: "Someone comments on what you opened"
  };
  public static readonly automationRepeatLabels: Readonly<Record<AutomationRepeat, string>> = {
    [AutomationRepeat.Once]: "Once",
    [AutomationRepeat.Hours]: "Every few hours",
    [AutomationRepeat.Daily]: "Every day",
    [AutomationRepeat.Weekdays]: "Chosen weekdays"
  };
  public static readonly automationToldStates: readonly AutomationRunState[] = [AutomationRunState.WaitsForPerson, AutomationRunState.Failed,
    AutomationRunState.Stopped, AutomationRunState.Skipped, AutomationRunState.Missed];
  public static readonly automationRunDots: Readonly<Record<AutomationRunState, string>> = {
    [AutomationRunState.Working]: "nol-teamrun-status-dot-live",
    [AutomationRunState.WaitsForPerson]: "nol-teamrun-status-dot-warning",
    [AutomationRunState.Done]: "nol-teamrun-status-dot-connected",
    [AutomationRunState.Failed]: "nol-teamrun-status-dot-failed",
    [AutomationRunState.Stopped]: String.empty,
    [AutomationRunState.Skipped]: String.empty,
    [AutomationRunState.Missed]: String.empty
  };
  public static readonly automationEventLabels: Readonly<Record<AutomationEventKind, string>> = {
    [AutomationEventKind.CheckFailed]: "A check fails",
    [AutomationEventKind.CheckPassed]: "All checks pass",
    [AutomationEventKind.PullRequestOpened]: "A pull request opens",
    [AutomationEventKind.IssueOpened]: "An issue opens",
    [AutomationEventKind.Commented]: "Someone comments"
  };
  public static readonly shownChatOwnChoices: number = 3;
  public static readonly permissionsLabel: string = "Permissions";
  public static readonly defaultModeTag: string = "Default";
  public static readonly noEffortLevels: string = "Effort levels unavailable. The model's default is used.";
  public static readonly refreshModelsLabel: string = "Refresh models";
  public static readonly settingsMenuWidth: number = 15.75;
  public static readonly sendLabel: string = "Send";
  public static readonly sendTooltip: string = "Send (Enter) · New line (Shift+Enter)";
  public static readonly stopLabel: string = "Stop";
  public static readonly addGlyph: IconName = "add";
  public static readonly removeGlyph: IconName = "close";
  public static readonly permissionsGlyph: IconName = "shield";
  public static readonly unrestrictedModeGlyph: IconName = "warning";
  public static readonly nextReplyModeGlyph: IconName = "schedule";
  public static readonly nextReplySuffix: string = ", next reply";
  public static readonly goOnMessage: string = "Go on with the work.";
  public static readonly planFirstGlyph: IconName = "checklist";
  public static readonly expandGlyph: IconName = "keyboard_arrow_down";
  public static readonly refreshGlyph: IconName = "refresh";
  public static readonly sendGlyph: IconName = "arrow_upward";
  public static readonly stopGlyph: IconName = "stop";
  public static readonly projectsViewName: string = "teamrun.projects";
  public static readonly projectsViewTitle: string = "Projects";
  public static readonly explorerTitle: string = "Explorer";
  public static readonly projectsViewIcon: IconName = "folder_open";
  public static readonly chatDeletedText: string = "This chat was deleted.";
  public static readonly conversationDocumentName: string = "teamrun.conversation";
  public static readonly imageDocumentName: string = "teamrun.image";
  public static readonly noChatPlaceholderName: string = "teamrun.noChat";
  public static readonly imageOpenModeSetting: string = "teamrun.imageOpenMode";
  public static readonly organizationMessageFlowSetting: string = "teamrun.organizationMessageFlow";
  public static readonly showLiveStepSetting: string = "teamrun.showLiveStep";
  public static readonly showTokenCountsSetting: string = "teamrun.showTokenCounts";
  public static readonly showLastTextOnlySetting: string = "teamrun.showLastTextOnly";
  public static readonly openFailedStepsSetting: string = "teamrun.openFailedSteps";
  public static readonly showFinishedTasksSetting: string = "teamrun.showFinishedTasks";
  public static readonly defaultShowLiveStep: boolean = true;
  public static readonly otherChatMessagesSetting: string = "teamrun.otherChatMessages";
  public static readonly otherChatMessagesOpen: string = "Open";
  public static readonly emptyRepliesSetting: string = "teamrun.emptyReplies";
  public static readonly minimumGroupedMessages: number = 2;
  public static readonly groupMinutesSetting: string = "teamrun.groupMinutes";
  public static readonly defaultGroupMinutes: number = 10;
  public static readonly otherChatFlagsSetting: string = "teamrun.otherChatFlags";
  public static readonly defaultOtherChatFlags: number = 3;
  public static readonly otherChatFlagsLabel: string = "For you in other chats";
  public static readonly messageFooterSetting: string = "teamrun.messageFooter";
  public static readonly messageFooterAlways: string = "Always";
  public static readonly minuteLength: number = 60_000;
  public static readonly defaultShowTokenCounts: boolean = false;
  public static readonly defaultShowLastTextOnly: boolean = true;
  public static readonly defaultOpenFailedSteps: boolean = false;
  public static readonly defaultShowFinishedTasks: boolean = true;
  public static readonly timeFormatSetting: string = "desktop.timeFormat";
  public static readonly dateTimeFormatSetting: string = "desktop.dateTimeFormat";
  public static readonly defaultTimeFormat: string = "h:mm a";
  public static readonly defaultDateTimeFormat: string = "MMM d, yyyy, h:mm a";
  public static readonly dayPeriodToken: string = "a";
  public static readonly timeRangeMark: string = "–";
  public static readonly timeTokens: readonly string[] = ["HH", "H", "hh", "h", "mm", "ss", "a"];
  public static readonly shortWeekdayToken: string = "EEE";
  public static readonly newTerminalsSetting: string = "teamrun.newTerminals";
  public static readonly chatNewTerminals: string = "Chat";
  public static readonly runOpensInSetting: string = "teamrun.runOpensIn";
  public static readonly runOpensInPanel: string = "Panel";
  public static readonly inlineTerminalRows: number = 15;
  public static readonly inlineTerminalMinimumRows: number = 8;
  public static readonly inlineTerminalRowTolerance: number = 1e-3;
  public static readonly runBodySite: string = "body";
  public static readonly runPlanSite: string = "plan";
  public static readonly runStepSitePrefix: string = "step:";
  public static readonly terminalNewCommand: string = "terminal.new";
  public static readonly browserOpenPageCommand: string = "browser.openPage";
  public static readonly browserClosePageCommand: string = "browser.closePage";
  public static readonly browserSearchCommand: string = "browser.search";
  public static readonly browserProfileKeyField: string = "profileKey";
  public static readonly browserOtherWorkspaceError: string = "PageOnOtherWorkspaceException";
  public static readonly browserInstanceField: string = "instance";
  public static readonly browserModuleId: string = "browser";
  public static readonly computerUseModuleId: string = "computer-use";
  public static readonly computerUseBorderColorSetMethod: string = "computer-use.borderColorSet";
  public static readonly gitHubReferenceHost: string = "github.com";
  public static readonly forkBranchSeparator: string = ":";
  public static readonly gitHubUnavailable: string = "GitHub gave no usable answer.";
  public static readonly gitHubRateLimited: string = "GitHub's rate limit is used up.";
  public static readonly gitHubSignedOut: string = "Sign in to GitHub to see it.";
  public static readonly gitHubRepositoryUnseen: string = "GitHub finds no such repository for your sign-in.";
  public static readonly outerLineBreaksPattern: RegExp = /^(?:\r?\n)+|(?:\r?\n)+$/g;
  public static readonly gitHubHomePattern: RegExp = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/;
  public static readonly terminalOwnerField: string = "owner";
  public static readonly terminalTabGroupField: string = "tabGroup";
  public static readonly imageClipboardToken: string = "teamrun.imageClipboard";
  public static readonly rowRevealToken: string = "teamrun.rowReveal";
  public static readonly listViewportSelector: string = ".nol-virtual-list-viewport";
  public static readonly listRowAttribute: string = "data-nol-row";
  public static readonly listRowsSelector: string = ".nol-virtual-list-rows";
  public static readonly listRowSelector: string = "[data-nol-row]";
  public static readonly listArticleSelector: string = "[data-nol-row] > [role='article']";
  public static readonly lineButtonSelector: string = "nol-teamrun-work-line .work-open";
  public static readonly lostFocusSelector: string = ".nol-virtual-list-viewport, [role='article']";
  public static readonly messageIdAttribute: string = "data-message-id";
  public static readonly messageIdSelector: string = "[data-message-id]";
  public static readonly otherRowId: string = "other-row";
  public static readonly focusVisibleSelector: string = ":focus-visible";
  public static readonly toolsPlaceSelector: string = ":is(.nol-message-footer, .name-work)";
  public static readonly statsButtonSelector: string = ".stats-button";
  public static readonly footerButtonSelectors: readonly string[] = [".cancel", ".nol-message-copy", Resources.statsButtonSelector];
  public static readonly replyLineSelector: string = "nol-teamrun-reply-line";
  public static readonly sentTextSelector: string = ".sent-text";
  public static readonly pinnedLineHeadSelector: string = "nol-teamrun-work-line.opened > .work-heading";
  public static readonly lineField: string = "line";
  public static readonly innermostElementSelector: string = ":not(:has(*), .nol-message-run-limit *)";
  public static readonly stepLineSelector: string = ".activity-step";
  public static readonly liveStepCardSelector: string = ".live-step-card";
  public static readonly ownPartSelector: string = ":scope > nol-message .nol-message-content:not(.nol-message-part *) > .nol-message-part";
  public static readonly lowestPartHeight: number = 20;
  public static readonly partsPerFrame: number = 20;
  public static readonly rowsDrawnAtOnce: number = 100;
  public static readonly workingLineSelector: string = ".activity-line";
  public static readonly anyElementSelector: string = "*";
  public static readonly terminalLauncherToken: string = "teamrun.terminalLauncher";
  public static readonly embeddedTerminalToken: string = "teamrun.embeddedTerminal";
  public static readonly providerTerminalRows: number = 16;
  public static readonly imageOpenActionLabels: Readonly<Record<ImageOpenMode, string>> = {
    [ImageOpenMode.Popup]: "Open modal",
    [ImageOpenMode.Tab]: "Open in a new tab"
  };
  public static readonly imageOpenActionGlyphs: Readonly<Record<ImageOpenMode, IconName>> = {
    [ImageOpenMode.Popup]: "open_in_new",
    [ImageOpenMode.Tab]: "tab"
  };
  public static readonly imageMenuLabel: string = "Image";
  public static readonly copyImageLabel: string = "Copy Image";
  public static readonly downloadImageLabel: string = "Download Image";
  public static readonly copyImageGlyph: IconName = "content_copy";
  public static readonly copiedImageLabel: string = "Copied";
  public static readonly copiedImageGlyph: IconName = "check";
  public static readonly copiedDuration: number = 1500;
  public static readonly downloadImageGlyph: IconName = "download";
  public static readonly imageCopyFailed: string = "The image could not be copied. Try again.";
  public static readonly imageSaveFailed: string = "The image could not be saved. Try again.";
  public static readonly imageLoading: string = "Loading image…";
  public static readonly imageLoadFailed: string = "This image could not be loaded.";
  public static readonly imageGenerationFailed: string = "Image generation failed";
  public static readonly imageLimitReached: string = "The image generation limit was reached.";
  public static readonly imageNotShown: string = "The image couldn't be shown.";
  public static readonly previousImageLabel: string = "Previous image";
  public static readonly nextImageLabel: string = "Next image";
  public static readonly previousImageGlyph: IconName = "arrow_back";
  public static readonly nextImageGlyph: IconName = "arrow_forward";
  public static readonly zoomInLabel: string = "Zoom in";
  public static readonly zoomOutLabel: string = "Zoom out";
  public static readonly fitImageLabel: string = "Fit image";
  public static readonly zoomInGlyph: IconName = "add";
  public static readonly zoomOutGlyph: IconName = "remove";
  public static readonly imageMinimumZoom: number = 0.1;
  public static readonly imageMaximumZoom: number = 4;
  public static readonly imageZoomStep: number = 1.25;
  public static readonly percentScale: number = 100;
  public static readonly imageCloseKey: string = "Escape";
  public static readonly imageCloseTabKey: string = "w";
  public static readonly imagePreviousKey: string = "ArrowLeft";
  public static readonly imageNextKey: string = "ArrowRight";
  public static readonly imagePanKeys: Readonly<Record<string, PanStep>> = {
    ArrowLeft: new PanStep(-1, 0),
    ArrowRight: new PanStep(1, 0),
    ArrowUp: new PanStep(0, -1),
    ArrowDown: new PanStep(0, 1)
  };
  public static readonly imagePanFraction: number = 0.1;
  public static readonly imageZoomInKeys: readonly string[] = ["+", "="];
  public static readonly imageZoomOutKey: string = "-";
  public static readonly imageFitKey: string = "0";
  public static readonly imageDisabledButtonSelector: string = "button:disabled";
  public static readonly imageCloseSelector: string = ".nol-teamrun-image-close";
  public static readonly imageSizeLimit: number = 256;
  public static readonly generatedImageLimit: number = 32;
  public static readonly imageReadLimit: number = 16;
  public static readonly imageShareLifetime: number = 9 * 60 * 1000;
  public static readonly unansweredImageLifetime: number = 60 * 1000;
  public static readonly imageByteLimit: number = 48 * 1024 * 1024;
  public static readonly clipboardImageMediaType: string = "image/png";
  public static readonly canvasTag: "canvas" = "canvas";
  public static readonly canvasContext: "2d" = "2d";
  public static readonly fallbackImageWidth: number = 300;
  public static readonly fallbackImageHeight: number = 150;
  public static readonly svgMediaType: DOMParserSupportedType = "image/svg+xml";
  public static readonly svgSizeAttributes: readonly string[] = ["width", "height"];
  public static readonly viewBoxAttribute: string = "viewBox";
  public static readonly viewBoxSeparatorPattern: RegExp = /[\s,]+/;
  public static readonly planNames: ReadonlyMap<string, ReadonlyMap<string, string>> = new Map([
    ["claude", new Map([["pro", "Pro"], ["max", "Max"]])],
    ["codex", new Map([
      ["free", "Free"], ["go", "Go"], ["plus", "Plus"], ["pro", "Pro"], ["prolite", "Pro Lite"], ["promax", "Pro Max"],
      ["team", "Business"], ["business", "Business"], ["self_serve_business_usage_based", "Business"], ["self_serve_business_prolite", "Business Pro Lite"],
      ["enterprise", "Enterprise"], ["ent26", "Enterprise"], ["hc", "Enterprise"], ["hc_consumption", "Enterprise"], ["law", "Enterprise"],
      ["finserv", "Enterprise"], ["enterprise_cbp_automation", "Enterprise"], ["enterprise_cbp_usage_based", "Enterprise"],
      ["edu", "Edu"], ["education", "Edu"], ["edu_plus", "Edu Plus"], ["edu_pro", "Edu Pro"],
      ["sci", "Academic Researchers"], ["sci_plus", "Academic Researchers Plus"]])]
  ]);
  public static readonly lessThanOneLeft: string = "Less than 1 left";
  public static readonly planCodeSeparator: string = "_";
  public static readonly planWordSeparator: string = " ";
  public static readonly upperCasePattern: RegExp = /\p{Lu}/u;
  public static readonly percentSuffix: string = "%";
  public static readonly speedPendingReason: string = "pending";
  public static readonly speedUnavailableNote: string = "Fast mode isn't available now.";
  public static readonly standardSpeedNote: string = "Replies run at standard speed.";
  public static readonly speedReasons: Readonly<Record<string, string>> = {
    free: "Fast mode needs a paid plan.",
    preference: "Fast mode is turned off in this provider's Claude Code preferences.",
    extra_usage_disabled: "Fast mode needs usage credits, which are turned off.",
    network_error: "Claude Code couldn't reach Anthropic to check fast mode.",
    not_first_party: "Fast mode works only when Claude Code connects to Anthropic directly.",
    disabled_by_env: "Fast mode is turned off by CLAUDE_CODE_DISABLE_FAST_MODE.",
    model_not_allowed: "The organization doesn't allow the fast mode model.",
    sdk_opt_in_required: "Claude Code takes fast mode only in a session started with it.",
    cooldown: "Fast mode reached its rate limit and comes back after a cooldown.",
    tier_not_served: "The provider served another speed."
  };

  public static readonly imageExtensions: Readonly<Record<string, string>> = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/gif": ".gif",
    "image/webp": ".webp",
    "image/svg+xml": ".svg"
  };
  public static readonly imageExtensionPattern: RegExp = /\.(?:png|jpe?g|gif|webp|svg)$/i;
  public static readonly base64PaddingPattern: RegExp = /=+$/;
  public static readonly writtenImageMediaTypes: Readonly<Record<string, string>> = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".svg": "image/svg+xml"
  };
  public static readonly imageKeySeparator: string = ":";
  public static readonly generatedImageName: string = "Generated image";
  public static readonly markdownImageName: string = "Image";
  public static readonly markdownImageKey: string = "markdown";
  public static readonly dataImageUrlPattern: RegExp = /^data:(image\/(?:png|jpeg|gif|webp|svg\+xml));base64,([A-Za-z0-9+/]+={0,2})$/i;
  public static readonly webAddressPattern: RegExp = /^https?:\/\/\S+$/i;
  public static readonly onlyMarkdownLinkPattern: RegExp = /^\[([^\]\n]*)\]\(<?([^()<>\s]+)>?\)$/u;
  public static readonly fileUrlPattern: RegExp = /^file:/iu;
  public static readonly fileReferenceKind: string = "File";
  public static readonly fileReferenceEscape: string = "%";
  public static readonly leadingBlankLinesPattern: RegExp = /^(?:[ \t]*\r?\n)+/u;
  public static readonly fileMenuOpenLabel: string = "Open";
  public static readonly showInFinderLabel: string = "Show in Finder";
  public static readonly showInFileExplorerLabel: string = "Show in File Explorer";
  public static readonly showInFileManagerLabel: string = "Show in the file manager";
  public static readonly openContainingFolderLabel: string = "Open containing folder";
  public static readonly fileReferenceIcon: string = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' "
    + "stroke='black' stroke-width='1.25' stroke-linejoin='round'%3E%3Cpath d='M3.5 1.5h6L13 5v9.5H3.5z'/%3E%3Cpath d='M9.5 1.5V5H13'/%3E%3C/svg%3E";
  public static readonly fileReferenceLightColor: string = "#59636E";
  public static readonly fileReferenceDarkColor: string = "#9198A1";
  public static readonly fileReferenceLightBackground: string = "color-mix(in srgb, #59636E 14%, transparent)";
  public static readonly fileReferenceDarkBackground: string = "color-mix(in srgb, #9198A1 18%, transparent)";
  public static readonly whitespacePattern: RegExp = /\s+/g;
  public static readonly middleButton: number = 1;
  public static readonly auxclickEventName: string = "auxclick";
  public static readonly base64PaddingCharacter: string = "=";
  public static readonly dataImagePixelLimit: number = 40_000_000;
  public static readonly projectsLayoutStorageKey: string = "teamrun.projectsLayout";
  public static readonly projectsLayoutFailureNotAnError: string = "a value that isn't an error";
  public static readonly collapsedProjectsField: string = "collapsedProjects";
  public static readonly pinnedChatsField: string = "pinnedChats";
  public static readonly projectOrderField: string = "projectOrder";
  public static readonly chatOrderField: string = "chatOrder";
  public static readonly organizationOrderField: string = "organizationOrder";
  public static readonly collapsedGroupsField: string = "collapsedGroups";
  public static readonly collapsedDepartmentsField: string = "collapsedDepartments";
  public static readonly organizationCardsShowField: string = "cardsShow";
  public static readonly organizationCardsField: string = "cards";
  public static readonly organizationChatShownField: string = "chatShown";
  public static readonly teammateGitIcon: IconName = "call_split";
  public static readonly teammatePullRequestsIcon: IconName = "merge";
  public static readonly teammateDocumentsIcon: IconName = "description";
  public static readonly teammatePageIcon: IconName = "web";
  public static readonly teammateCanvasIcon: IconName = "dashboard";
  public static readonly teammateWorkReading: string = "Reading…";
  public static readonly teammateNoBranch: string = "No branch checked out";
  public static readonly teammateNoFolder: string = "No working folder yet";
  public static readonly teammateNoRepository: string = "No Git repository";
  public static readonly teammateNoChanges: string = "No changes";
  public static readonly teammateNoUpstream: string = "No upstream branch";
  public static readonly teammateGitMissing: string = "The Git module isn't installed";
  public static readonly teammateGitHubMissing: string = "The GitHub module isn't installed";
  public static readonly teammateGitHubSignedOut: string = "Sign in to GitHub to see pull requests";
  public static readonly teammateNoPullRequests: string = "No open pull requests";
  public static readonly teammatePullRequestFolderLimit: number = 10;
  public static readonly pullRequestCheckingReadInterval: number = 60_000;
  public static readonly pullRequestOpenReadInterval: number = 180_000;
  public static readonly pullRequestLiveCheckingReadInterval: number = 300_000;
  public static readonly pullRequestLiveReadInterval: number = 1_800_000;
  public static readonly pullRequestBranchReadInterval: number = 300_000;
  public static readonly pullRequestSettledReadInterval: number = 1_800_000;
  public static readonly pullRequestLongestReadInterval: number = 1_800_000;
  public static readonly pullRequestWakeCheckInterval: number = 30_000;
  public static readonly pullRequestWakeGap: number = 120_000;
  public static readonly onlineEvent: string = "online";
  public static readonly pullRequestFollower: string = "teamrun";
  public static readonly pullRequestCommitReads: number = 20;
  public static readonly pullRequestHeadPages: number = 10;
  public static readonly pullRequestUnfocusedFactor: number = 4;
  public static readonly pullRequestHourlyRequests: number = 600;
  public static readonly pullRequestLongestAhead: number = 720_000;
  public static readonly pullRequestRecentAge: number = 60_000;
  public static readonly pullRequestSettleDelay: number = 5_000;
  public static readonly pullRequestReadRequests: number = 4;
  public static readonly pullRequestNumberRequests: number = 2;
  public static readonly millisecondsPerHour: number = 3_600_000;
  public static readonly visibilityChangeEvent: string = "visibilitychange";
  public static readonly pullRequestCountSeparator: string = ", ";
  public static readonly pullRequestFolderKeySeparator: string = "\n";
  public static readonly chatPullRequestsCardsLabel: string = "Pull requests";
  public static readonly teammatePullRequestRows: number = 5;
  public static readonly popoverSelector: string = ".nol-popover";
  public static readonly pullRequestTitleSelector: string = ".title";
  public static readonly teammatePullRequestsFailingHeading: string = "Failing";
  public static readonly checksRunningLabel: string = "Checks running";
  public static readonly checksPassedLabel: string = "Checks passed";
  public static readonly pullRequestsUnreadIcon: IconName = "warning";
  public static readonly pullRequestStateWords: Readonly<Record<ReferenceState, string>> = {
    [ReferenceState.Open]: "open",
    [ReferenceState.Draft]: "draft",
    [ReferenceState.Merged]: "merged",
    [ReferenceState.Closed]: "closed",
    [ReferenceState.ClosedDone]: "closed",
    [ReferenceState.ClosedNotPlanned]: "closed"
  };
  public static readonly pullRequestStateLabels: Readonly<Record<ReferenceState, string>> = {
    [ReferenceState.Open]: "Open",
    [ReferenceState.Draft]: "Draft",
    [ReferenceState.Merged]: "Merged",
    [ReferenceState.Closed]: "Closed",
    [ReferenceState.ClosedDone]: "Closed",
    [ReferenceState.ClosedNotPlanned]: "Closed"
  };
  public static readonly chatChangesViewName: string = "teamrun.chatChanges";
  public static readonly chatChangesTitle: string = "Work";
  public static readonly chatChangesViewIcon: IconName = "merge";
  public static readonly chatPullRequestsHeading: string = "Pull requests";
  public static readonly teammateIssuesHeading: string = "Issues";
  public static readonly addIssueLabel: string = "Add issue";
  public static readonly addIssueItemLabel: string = "Add issue…";
  public static readonly issueFieldLabel: string = "Issue";
  public static readonly issueFieldPlaceholder: string = "Issue number or address";
  public static readonly issueAddLabel: string = "Add";
  public static readonly issueMenuIcon: IconName = "more_horiz";
  public static readonly issueNumberPattern: RegExp = /^#?(\d{1,9})$/u;
  public static readonly issueNamePattern: RegExp = /^([\w.-]{1,100}\/[\w.-]{1,100})#(\d{1,9})$/;
  public static readonly gitHubIssueAddress: string = "https://github.com/$1/issues/$2";
  public static readonly issueAddressPattern: RegExp =
    /^https?:\/\/([^/\s?#@]{1,255})\/([\w.-]{1,100}\/[\w.-]{1,100})\/issues\/(\d{1,9})\/?(?:[?#]\S*)?$/i;
  public static readonly issueUnknownText: string = "Write the issue's number, its address, or a name such as owner/repository#12.";
  public static readonly issueRepositoryUnknownText: string = "This chat has no GitHub repository yet, so name the issue's too, such as owner/repository#12.";
  public static readonly issueRepositoriesText: string = "This chat works in several repositories, so name the issue's too, such as owner/repository#12.";
  public static readonly issueOwnerSelector: string = "[data-issue-owner]";
  public static readonly addIssueSelector: string = ".add-issue";
  public static readonly chatUncommittedHeading: string = "Uncommitted changes";
  public static readonly workUncommittedThisChatHeading: string = "Uncommitted changes · This chat";
  public static readonly workChatIcon: IconName = "chat_bubble";
  public static readonly workScopeLabel: string = "Chats";
  public static readonly workThisChatLabel: string = "This chat";
  public static readonly workAllChatsLabel: string = "All chats";
  public static readonly workNothingOpenText: string = "No open issues or pull requests.";
  public static readonly workSignedOutText: string = "You're signed out of GitHub.";
  public static readonly workSignInLabel: string = "Sign in";
  public static readonly chatLinesUnreadText: string = "Couldn't read changes.";
  public static readonly everyChatKey: string = "*";
  public static readonly accessFailureKey: string = "access";
  public static readonly createdFailureKey: string = "created";
  public static readonly teammateFailureSource: string = "teammate";
  public static readonly repositoryFailureSource: string = "repository";
  public static readonly branchFailureSource: string = "branch";
  public static readonly numberFailureSource: string = "number";
  public static readonly pushLogFailureSource: string = "pushLog";
  public static readonly writtenFailureSource: string = "written";
  public static readonly folderFailureSource: string = "folder";
  public static readonly headFailureSource: string = "head";
  public static readonly originFailureSource: string = "origin";
  public static readonly issueFailureSource: string = "issues";
  public static readonly commitFailureSource: string = "commits";
  public static readonly pullRequestTextFailureSource: string = "pullRequestTexts";
  public static readonly issuePathSeparator: string = ", ";
  public static readonly teammateNoDocuments: string = "None";
  public static readonly teammateNoArtifacts: string = "No artifacts yet";
  public static readonly actingEntryDelay: number = 150;
  public static readonly actingFreshAge: number = 10_000;
  public static readonly actingNamedRules: number = 3;
  public static readonly actingCommentRows: number = 4;
  public static readonly actingCommentLimit: number = 65_536;
  public static readonly actingCommitLength: number = 7;
  public static readonly actingApproveMenuLabel: string = "Approve…";
  public static readonly actingRequestMenuLabel: string = "Request changes…";
  public static readonly actingMergeLabel: string = "Merge";
  public static readonly actingMergeMenuLabel: string = "Merge…";
  public static readonly actingSkipLabel: string = "Merge and skip the rules";
  public static readonly actingSkipMenuLabel: string = "Merge and skip the rules…";
  public static readonly actingCloseMenuLabel: string = "Close…";
  public static readonly actingLookLabel: string = "Look again";
  public static readonly actingCommentLabel: string = "What should change";
  public static readonly actingCloseText: string = "Its branch stays, and the pull request can be opened again.";
  public static readonly actingNamedText: string = "This merge skips:";
  public static readonly actingOwnNote: string = "Approve isn't here because this pull request was opened in your name.";
  public static readonly actingMergeNotes: Readonly<Partial<Record<PullRequestBlock, string>>> = {
    [PullRequestBlock.Draft]: "It can't merge yet: it's a draft.",
    [PullRequestBlock.Conflict]: "It can't merge yet: it conflicts with its base branch.",
    [PullRequestBlock.Queue]: "Its base branch merges through a queue, so merge it on GitHub.",
    [PullRequestBlock.NotKnown]: "GitHub doesn't know yet whether it can merge."
  };
  public static readonly actingMethodLabels: Readonly<Record<MergeMethod, string>> = {
    [MergeMethod.Merge]: "Create a merge commit",
    [MergeMethod.Squash]: "Squash and merge",
    [MergeMethod.Rebase]: "Rebase and merge"
  };
  public static readonly actingMethodMenuLabels: Readonly<Record<MergeMethod, string>> = {
    [MergeMethod.Merge]: "Create a merge commit…",
    [MergeMethod.Squash]: "Squash and merge…",
    [MergeMethod.Rebase]: "Rebase and merge…"
  };
  public static readonly actingSignedOut: string = "Sign in to GitHub to do this. Nothing was sent.";
  public static readonly actingChanged: string = "The pull request changed meanwhile, so nothing was sent. Look at it again.";
  public static readonly actingRulesChanged: string = "What the rules ask for changed meanwhile, so nothing was sent. Look at it again.";
  public static readonly actingUnsure: string = "GitHub's answer didn't come, so it isn't known yet whether this was done.";
  public static readonly actingUntold: string = "GitHub's answer didn't come, and TeamRun can't tell whether this was done. Check on GitHub first.";
  public static readonly actingNothingDone: string = "Nothing was done.";
  public static readonly actingUnlisted: string = "TeamRun doesn't see this pull request among the open ones any more.";
  public static readonly actingEnded: string = "The pull request isn't open any more.";
  public static readonly actingNotAllowed: string = "GitHub doesn't let you do this here any more.";
  public static readonly actingMethodGone: string = "The repository doesn't allow this way to merge any more.";
  public static readonly actingRefused: string = "GitHub refused it and gave no reason.";
  public static readonly teammateDraftPullRequest: string = "Draft";
  public static readonly teammateReviewLabels: Readonly<Record<ReviewDecision, string>> = {
    [ReviewDecision.Waiting]: "Waiting for review",
    [ReviewDecision.ChangesRequested]: "Changes requested",
    [ReviewDecision.Approved]: "Approved"
  };
  public static readonly teammateDocumentSeparator: string = ", ";
  public static readonly teammateDocumentsShown: number = 2;
  public static readonly teammateCiLabels: Readonly<Record<CheckState, CiLabel>> = {
    [CheckState.Failed]: new CiLabel("CI failed", "ci-failed"),
    [CheckState.Running]: new CiLabel("CI running", "ci-running"),
    [CheckState.Queued]: new CiLabel("CI running", "ci-running"),
    [CheckState.Succeeded]: new CiLabel("CI passed", "ci-passed"),
    [CheckState.Neutral]: new CiLabel("CI passed", "ci-passed")
  };
  public static readonly legacyPinnedChatsField: string = "pinnedConversations";
  public static readonly legacyChatOrderField: string = "conversationOrder";
  public static readonly conversationListIdPrefix: string = "teamrun-conversations-";
  public static readonly pinnedGroupId: string = "teamrun-pinned-group";
  public static readonly projectsGroupId: string = "teamrun-projects-group";
  public static readonly chatsGroupId: string = "teamrun-chats-group";
  public static readonly organizationsGroupId: string = "teamrun-organizations-group";
  public static readonly projectConversationCount: number = 10;
  public static readonly newConversationLabel: string = "New chat";
  public static readonly openProjectLabel: string = "Open folder";
  public static readonly openBrowserLabel: string = "Open browser";
  public static readonly searchConversationsLabel: string = "Search chats";
  public static readonly forgetProjectLabel: string = "Forget project";
  public static readonly renameConversationLabel: string = "Rename";
  public static readonly deleteConversationLabel: string = "Delete";
  public static readonly archiveLabel: string = "Archive";
  public static readonly archiveIcon: IconName = "archive";
  public static readonly archiveAnywayLabel: string = "Archive anyway";
  public static readonly unarchiveLabel: string = "Unarchive";
  public static readonly undoLabel: string = "Undo";
  public static readonly unarchiveIcon: IconName = "unarchive";
  public static readonly archivedLabel: string = "Archived";
  public static readonly archivedChatsTitle: string = "Archived chats";
  public static readonly archivedChatsIcon: IconName = "inventory_2";
  public static readonly archivedChatsHint: string =
    "Archived chats keep their messages and files. Open one to read it, or send a message in it to bring it back.";
  public static readonly archivedChatNote: string = "This chat is archived. A message brings it back.";
  public static readonly archivedChatsDocumentName: string = "teamrun.archivedChats";
  public static readonly archivedChatsDocumentInstance: string = "archivedChats";
  public static readonly archivedChatsShown: number = 200;
  public static readonly archivedChatsSearchLabel: string = "Search archived chats";
  public static readonly archivedChatColumn: string = "Chat";
  public static readonly archivedProjectColumn: string = "Project";
  public static readonly archivedAtColumn: string = "Archived";
  public static readonly noProjectLabel: string = "No project";
  public static readonly noArchivedChats: string = "No chat is archived.";
  public static readonly noArchivedChatsFound: string = "No archived chat matches.";
  public static readonly yesterdayLabel: string = "Yesterday";
  public static readonly pinLabel: string = "Pin";
  public static readonly unpinLabel: string = "Unpin";
  public static readonly pinnedTitle: string = "Pinned";
  public static readonly pinnedIcon: IconName = "keep";
  public static readonly projectsIcon: IconName = "folder_copy";
  public static readonly chatsTitle: string = "Chats";
  public static readonly chatsIcon: IconName = "chat";
  public static readonly organizationsTitle: string = "Organizations";
  public static readonly organizationsIcon: IconName = "corporate_fare";
  public static readonly departmentPathSeparator: string = " › ";
  public static readonly openOrganizationLabel: string = "Open organization";
  public static readonly renameOrganizationTitle: string = "Rename organization";
  public static readonly newOrganizationTitle: string = "New organization";
  public static readonly organizationNameFieldLabel: string = "Name";
  public static readonly organizationNameMaxLength: number = 100;
  public static readonly controlCharacterPattern: RegExp = /[\p{Cc}\p{Zl}\p{Zp}]/u;
  public static readonly nameHasControlCharacter: string = "A name can't hold a tab, a line break or another control character.";
  public static readonly setOrganizationFolderLabel: string = "Set the default folder…";
  public static readonly changeOrganizationFolderLabel: string = "Change the default folder…";
  public static readonly clearOrganizationFolderLabel: string = "Clear the default folder";
  public static readonly deleteOrganizationTitle: string = "Delete organization";
  public static readonly noProjects: string = "Open a folder to start.";
  public static readonly noConversations: string = "No chats yet.";
  public static readonly untitledConversation: string = "Untitled";
  public static readonly workingLabel: string = "Working";
  public static readonly awaitingApprovalLabel: string = "Waiting for permission";
  public static readonly awaitingAnswerLabel: string = "Waiting for your answer";
  public static readonly awaitingApprovalGlyph: IconName = "front_hand";
  public static readonly awaitingAnswerGlyph: IconName = "help";
  public static readonly rowMenuLabel: string = "More";
  public static readonly waitingMessagesLabel: string = "Waiting messages";
  public static readonly editWaitingLabel: string = "Edit";
  public static readonly sendWaitingNowLabel: string = "Send now";
  public static readonly removeWaitingLabel: string = "Remove";
  public static readonly deliveryMenuLabel: string = "Other ways to send";
  public static readonly saveWaitingLabel: string = "Save the waiting message";
  public static readonly cancelEditingLabel: string = "Cancel";
  public static readonly editingWaitingNote: string = "Editing a waiting message";
  public static readonly editingFilesNote: string = "Files stay attached";
  public static readonly editingFilesRefused: string = "Save your edit, then send new files in a separate message.";
  public static readonly saveEditLabel: string = "Save";
  public static readonly recipientsLabel: string = "Recipients";
  public static readonly recipientPermissionsLabel: string = "Each recipient's permissions";
  public static readonly mixedPermissionsLabel: string = "Mixed permissions";
  public static readonly deliveryGlyphs: Readonly<Record<MessageDelivery, IconName>> = {
    [MessageDelivery.Steer]: "subdirectory_arrow_right",
    [MessageDelivery.Queue]: "library_add",
    [MessageDelivery.StopAndSend]: "arrow_upward"
  };
  public static readonly stepDetachedNote: string = "Moved to the background";
  public static readonly steererName: string = "the teammate";
  public static readonly steerTurnAction: string = "read a message during its reply";
  public static readonly deliveryLabels: Readonly<Record<MessageDelivery, string>> = {
    [MessageDelivery.Steer]: "Steer",
    [MessageDelivery.Queue]: "Queue",
    [MessageDelivery.StopAndSend]: "Stop and send"
  };
  public static readonly treeMoveShortcuts: string = "Control+Shift+ArrowUp Control+Shift+ArrowDown";
  public static readonly macTreeMoveShortcuts: string = "Meta+Shift+ArrowUp Meta+Shift+ArrowDown";
  public static readonly treeMoveGroup: string = "teamrun-tree-move";
  public static readonly treeKeepShortcut: string = "Control+Enter";
  public static readonly macTreeKeepShortcut: string = "Meta+Enter";
  public static readonly renameKey: string = "F2";
  public static readonly showMoreKeyPrefix: string = "more:";
  public static readonly noConversationsKeyPrefix: string = "none:";
  public static readonly chatsShowMoreKey: string = "more:chats";
  public static readonly chatsOrderKey: string = "chats";
  public static readonly renameTitle: string = "Rename chat";
  public static readonly renameFieldLabel: string = "Title";
  public static readonly deleteTitle: string = "Delete chat";
  public static readonly moveToLabel: string = "Move to provider";
  public static readonly moveToIcon: IconName = "sync_alt";
  public static readonly moveToProjectLabel: string = "Move to project…";
  public static readonly moveToAnotherProjectLabel: string = "Move to another project…";
  public static readonly moveToFolderLabel: string = "Move to a folder…";
  public static readonly moveTitle: string = "Move chat to a project";
  public static readonly moveConfirmLabel: string = "Move";
  public static readonly moveToUnitLabel: string = "Move to unit";
  public static readonly moveToUnitIcon: IconName = "account_tree";
  public static readonly organizationListSelector: string = ".nol-teamrun-organization-list";
  public static readonly rowDropAttribute: string = "data-nol-teamrun-drop";
  public static readonly dragPreviewSelector: string = ".cdk-drag-preview";
  public static readonly droppedPreviewClass: string = "nol-teamrun-dropped";
  public static readonly teammateDropEdge: number = 0.5;
  public static readonly unitDropEdge: number = 0.25;
  public static readonly moveToProjectIcon: IconName = "drive_file_move";
  public static readonly attachFolderLabel: string = "Attach a folder…";
  public static readonly replaceFolderLabel: string = "Replace the folder…";
  public static readonly detachFolderLabel: string = "Detach the folder";
  public static readonly attachFolderIcon: IconName = "folder_open";
  public static readonly detachFolderIcon: IconName = "folder_off";
  public static readonly replaceFolderIcon: IconName = "sync_alt";
  public static readonly showFolderIcon: IconName = "open_in_new";
  public static readonly folderContentsIcon: IconName = "format_list_bulleted";
  public static readonly addFolderLabel: string = "Add a folder…";
  public static readonly mainFolderNote: string = "Main";
  public static readonly ownFolderLabel: string = "TeamRun's own folder for this chat";
  public static readonly addExtraFolderLabel: string = "Add an extra folder…";
  public static readonly extraFoldersIcon: IconName = "folder_copy";
  public static readonly replaceFolderTitle: string = "Replace the attached folder";
  public static readonly replaceFolderConfirmLabel: string = "Replace";
  public static readonly menuItemPathSelector: string = ".nol-menu-item-description";
  public static readonly detachFolderTitle: string = "Detach the folder from this chat?";
  public static readonly detachFolderConfirmLabel: string = "Detach";
  public static readonly removeFolderTitle: string = "Remove the folder from this chat?";
  public static readonly removeFolderConfirmLabel: string = "Remove";
  public static readonly forgetTitle: string = "Forget project";
  public static readonly forgetConfirmLabel: string = "Forget";
  public static readonly rewindLabel: string = "Rewind to here";
  public static readonly rewindGlyph: IconName = "history";
  public static readonly messageStatusLabels: Readonly<Record<MessageStatus, string | null>> = {
    [MessageStatus.Pending]: null,
    [MessageStatus.Running]: null,
    [MessageStatus.AwaitingApproval]: Resources.awaitingApprovalLabel,
    [MessageStatus.Completed]: null,
    [MessageStatus.Failed]: "Failed",
    [MessageStatus.Moved]: null,
    [MessageStatus.Cancelled]: "Cancelled",
    [MessageStatus.Interrupted]: "Interrupted"
  };
  public static readonly rewindTitle: string = "Rewind the chat";
  public static readonly rewoundWithoutFilesTitle: string = "Rewound the chat, but not its files";
  public static readonly rewindRemovedText: string = "This removes this message and everything after it.";
  public static readonly rewindKeepsSessionText: string = "The next reply still knows what was said before.";
  public static readonly rewindFreshSessionText: string = "The next reply starts fresh and is told what was said before; in a long chat, only the latest part.";
  public static readonly restoreFilesLabel: string = "Also put the files back as they were before this message";
  public static readonly restoreFilesThereLabel: string = "Also put the files back as they were then";
  public static readonly restoringFilesLabel: string = "Restoring files…";
  public static readonly rewindingLabel: string = "Rewinding…";
  public static readonly rewindProgressDelay: number = 500;
  public static readonly rewindProgressSecondsDelay: number = 3_000;
  public static readonly rewindConfirmLabel: string = "Rewind";
  public static readonly replaceDraftTitle: string = "Replace your unsent message";
  public static readonly replaceDraftText: string = "The composer holds a message you haven't sent. Put the rewound message in its place?";
  public static readonly replaceDraftLabel: string = "Replace";
  public static readonly closeLabel: string = "Close";
  public static readonly saveLabel: string = "Save";
  public static readonly dismissLabel: string = "Dismiss";
  public static readonly checkpointTooLargeTitle: string = "This folder is too large to checkpoint";
  public static readonly checkpointTooLargePoints: readonly string[] = ["Only the changes the teammate's own tools made are listed.",
    "Rewinding to this reply won't restore its files.", "Rewinding to an earlier reply still restores the whole folder."];
  public static readonly followIgnoreFilesLink: string = "Turn on Follow .gitignore files";
  public static readonly followIgnoreFilesHint: string = "Leaves out build output and other ignored files, so the folder fits";
  public static readonly followIgnoreFilesSetting: string = "checkpoints.followIgnoreFiles";
  public static readonly checkpointsSettingsPage: string = "Checkpoints";
  public static readonly gitAccountsSettingsPage: string = "git.accounts";
  public static readonly restoreDatabaseCommand: string = "desktop.restoreDatabase";
  public static readonly restoredModuleArgument: string = "module";
  public static readonly backupMadeAtArgument: string = "backupMadeAt";
  public static readonly restoreBackupLabel: string = "Restore the backup";
  public static readonly backupGoneText: string = "The backup isn't there any more.";
  public static readonly restoreProblemSelector: string = ".reply-restore-problem";
  public static readonly openSettingsCommand: string = "desktop.openSettings";
  public static readonly settingsPageArgument: string = "page";
  public static readonly checkpointWarningIcon: IconName = "warning";
  public static readonly settingsIcon: IconName = "settings";
  public static readonly newConversationIcon: IconName = "edit_square";
  public static readonly openProjectIcon: IconName = "folder_open";
  public static readonly openBrowserIcon: IconName = "language";
  public static readonly searchIcon: IconName = "search";
  public static readonly moreIcon: IconName = "more_vert";
  public static readonly expandedIcon: IconName = "keyboard_arrow_down";
  public static readonly collapsedIcon: IconName = "chevron_right";
  public static readonly addIcon: IconName = "add";
  public static readonly forgetIcon: IconName = "delete";
  public static readonly folderMissingIcon: IconName = "folder_off";
  public static readonly folderMissingLabel: string = "Folder missing or unreachable";
  public static readonly editIcon: IconName = "edit";
  public static readonly pinIcon: IconName = "keep";
  public static readonly unpinIcon: IconName = "keep_off";
  public static readonly closeIcon: IconName = "close";
  public static readonly providerMenuIcon: IconName = "more_horiz";
  public static readonly enableProviderIcon: IconName = "check_circle";
  public static readonly updateProviderIcon: IconName = "download";
  public static readonly approvalRequesterKind: string = "Teammate";
  public static readonly moduleWithdrawal: string = "This request was withdrawn before it was answered.";
  public static readonly approvalRefusals: Readonly<Record<ApprovalRefusal, string>> = {
    [ApprovalRefusal.Expired]: "Nobody answered this request in time.",
    [ApprovalRefusal.Stopped]: "The reply was stopped before this request was answered.",
    [ApprovalRefusal.ModeChanged]: "TeamRun denied this request because the permission mode changed.",
    [ApprovalRefusal.Restricted]: "TeamRun denied this request because the permission mode doesn't allow it.",
    [ApprovalRefusal.Withdrawn]: "The teammate withdrew this request."
  };
  public static readonly approvalExpired: string = "Expired";
  public static readonly approvalDeniedByTeamRun: string = "Denied by TeamRun";
  public static readonly approvalTeamRun: string = "TeamRun";
  public static readonly approvalDecidedBy: string = "You";
  public static readonly approvalHeadings: Readonly<Record<ApprovalKind, string>> = {
    [ApprovalKind.Command]: "Run a command",
    [ApprovalKind.FileChange]: "Change files",
    [ApprovalKind.Tool]: "Use a tool",
    [ApprovalKind.Plan]: "Approve the plan",
    [ApprovalKind.Question]: "Answer questions",
    [ApprovalKind.Permission]: "Allow a change"
  };
  public static readonly approvalKindNames: Readonly<Record<ApprovalKind, string | null>> = {
    [ApprovalKind.Command]: "command",
    [ApprovalKind.FileChange]: "file change",
    [ApprovalKind.Tool]: "tool",
    [ApprovalKind.Plan]: "plan",
    [ApprovalKind.Question]: null,
    [ApprovalKind.Permission]: null
  };
  public static readonly permissionModuleNames: Readonly<Record<string, string>> = {
    [GitNames.moduleId]: "Git",
    [GitHubNames.moduleId]: "GitHub",
    [Resources.browserModuleId]: "Browser",
    [Resources.computerUseModuleId]: "Computer use",
    [Resources.moduleId]: "TeamRun"
  };
  public static readonly permissionWaitMilliseconds: number = 300_000;
  public static readonly secretDetailValue: string = "hidden";
  public static readonly windowsLineBreak: RegExp = /\r\n/gu;
  public static readonly lineBreak: string = "\n";
  public static readonly textLineBreakPattern: RegExp = /\r?\n/;
  public static readonly permissionBlockSeparator: string = "\n\n";
  public static readonly agentTextLinePrefix: string = "\u2502 ";
  public static readonly lineStartingWithSpace: RegExp = /\n[\s\u2800]/u;
  public static readonly unseenControls: RegExp = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/u;
  public static readonly unseenFormats: RegExp =
    /(?![\ufe00-\ufe0f\u{e0100}-\u{e01ef}])[\p{Default_Ignorable_Code_Point}\p{Cf}\u115f\u1160\u2028\u2029\u3164\uffa0\ud800-\udfff]/u;
  public static readonly unappliedVariationSelectors: RegExp =
    /(?<![\p{Emoji}\p{Ideographic}])[\ufe0e\ufe0f]|(?<!\p{Ideographic})[\ufe00-\ufe0d\u{e0100}-\u{e01ef}]/u;
  public static readonly unseenCharacters: RegExp =
    new RegExp(`${Resources.unseenControls.source}|${Resources.unseenFormats.source}|${Resources.unappliedVariationSelectors.source}`, "gu");
  public static readonly tabCharacter: string = "\t";
  public static readonly quotationMark: string = "\"";
  public static readonly literalCodes: RegExp = new RegExp(`\\\\+(?=u\\{[0-9A-F]{4,6}\\}|${Resources.unseenCharacters.source})`, "gu");
  public static readonly backslashesBeforeLineBreak: RegExp = /\\+(?=\n)/gu;
  public static readonly answerOptionId: string = "answer";
  public static readonly skipOptionId: string = "skip";
  public static readonly approvalIdAttribute: string = "data-nol-teamrun-approval";
  public static readonly replyArticleSelector: string = "[role='article']";
  public static readonly questionControlSelector: string = "nol-teamrun-question-card :is(input:not([aria-disabled='true']), button):not(:disabled)";
  public static readonly questionPickAny: string = "Pick any";
  public static readonly questionOtherPlaceholder: string = "Other…";
  public static readonly questionTextPlaceholder: string = "Your answer";
  public static readonly questionAnswerLabel: string = "Answer";
  public static readonly questionSkipLabel: string = "Skip";
  public static readonly questionActionsLabel: string = "Answer or skip";
  public static readonly questionSending: string = "Sending your answer";
  public static readonly questionSendFailed: string = "Your answer couldn't be sent. Try again.";
  public static readonly questionHiddenAnswer: string = "Hidden";
  public static readonly questionAnswerSeparator: string = ", ";
  public static readonly questionIdPrefix: string = "nol-teamrun-question-";
  public static readonly questionActionsSelector: string = ".nol-teamrun-question-text :is(a, button)";
  public static readonly questionSendingKeyPrefix: string = "nol-teamrun-question-sending-";
  public static readonly replyEndedKeyPrefix: string = "nol-teamrun-reply-ended-";
  public static readonly approvalAskedKeyPrefix: string = "nol-teamrun-approval-asked-";
  public static readonly historyLabel: string = "Messages";
  public static readonly emptyHistoryText: string = "Say what you need; the team replies here.";
  public static readonly noConversationText: string = "Choose or create a chat.";
  public static readonly activitySlot: string = "activity";
  public static readonly liveStepSlot: string = "live-step";
  public static readonly cardSlotKind: string = "card";
  public static readonly imageSlotKind: string = "image";
  public static readonly imagesSlotKind: string = "images";
  public static readonly errorSlotKind: string = "error";
  public static readonly stoppedSlotKind: string = "stopped";
  public static readonly approvalsSlotKind: string = "approvals";
  public static readonly steeredSlotKind: string = "steered";
  public static readonly foldedRowEnd: string = "folded";
  public static readonly lineRowEnd: string = "line";
  public static readonly nothingSlot: string = "nothing";
  public static readonly filesSlot: string = "files";
  public static readonly clippedFilesSlot: string = "clippedFiles";
  public static readonly loadingRestLabel: string = "Loading the rest…";
  public static readonly clippedWakeNote: string = "Not all of this is shown.";
  public static readonly clippedDiffsNote: string = "Couldn't load the rest of some diffs.";
  public static readonly clippedPlanNote: string = "The plan shows only its first part.";
  public static readonly pagesSlot: string = "pages";
  public static readonly linkCardSlot: string = "linkCard";
  public static readonly writtenImagesSlot: string = "writtenImages";
  public static readonly readingRestSlot: string = "readingRest";
  public static readonly readingRestNote: string = "Reading this reply's earlier steps…";
  public static readonly unreadRestNote: string = "This reply's earlier steps couldn't be read.";
  public static readonly attachedImagesSlot: string = "attachedImages";
  public static readonly attachedFilesSlot: string = "attachedFiles";
  public static readonly wakeReceivedSlot: string = "wakeReceived";
  public static readonly resumeNoteSlot: string = "resumeNote";
  public static readonly returnNoteSlot: string = "returnNote";
  public static readonly outcomeSlot: string = "outcome";
  public static readonly sustainNoteSlot: string = "sustainNote";
  public static readonly planBlockSlot: string = "planBlock";
  public static readonly planActionsInset: string = "calc(var(--nol-space-2) + var(--nol-border-width) + (var(--nol-code-header-height) - var(--nol-icon-button-target)) / 2)";
  public static readonly planCardSelector: string = "nol-teamrun-plan-card";
  public static readonly markdownLinkSelector: string = "a.nol-markdown-link";
  public static readonly planUsageStatusItem: string = "teamrun.planUsage";
  public static readonly planUsageGlyph: IconName = "data_usage";
  public static readonly planLimitGlyph: IconName = "warning";
  public static readonly planWarningPercent: number = 75;
  public static readonly planCriticalPercent: number = 90;
  public static readonly wholePercent: number = 100;
  public static readonly organizationUsageWarning: number = 0.8;
  public static readonly planUsageLabel: string = "Plan usage";
  public static readonly nearPlanLimitLabel: string = "Near the plan limit";
  public static readonly usedUpLabel: string = "Used up";
  public static readonly stoppedLimitLabel: string = "Limit";
  public static readonly noPlanUsageLabel: string = "Not reported";
  public static readonly noPlanUsageMark: string = "—";
  public static readonly noUsageReportedLabel: string = "No usage reported";
  public static readonly unlimitedPlanLabel: string = "Unlimited";
  public static readonly noResetLabel: string = "no reset time reported";
  public static readonly shownPlanWindows: number = 2;
  public static readonly dayMilliseconds: number = 86_400_000;
  public static readonly weekMilliseconds: number = 604_800_000;
  public static readonly secondMilliseconds: number = 1_000;
  public static readonly minuteMilliseconds: number = 60_000;
  public static readonly planReadMilliseconds: number = 300_000;
  public static readonly planOpenedReadMilliseconds: number = 60_000;
  public static readonly hourMinutes: number = 60;
  public static readonly dayHours: number = 24;
  public static readonly usageNumberLocale: string = "en-US";
  public static readonly smallCostUsd: number = 0.01;
  public static readonly smallCostDigits: number = 4;
  public static readonly costDigits: number = 2;
  public static readonly compactCountOptions: Intl.NumberFormatOptions = { notation: "compact" };
  public static readonly newInputKinds: readonly string[] = ["claude", "codex"];
  public static readonly statsGlyph: IconName = "query_stats";
  public static readonly copyGlyph: IconName = "content_copy";
  public static readonly copiedGlyph: IconName = "check";
  public static readonly copyMessageLabel: string = "Copy message";
  public static readonly showStatsLabel: string = "Show stats";
  public static readonly replyStatsLabel: string = "Reply stats";
  public static readonly tokensInLabel: string = "Tokens in";
  public static readonly fromCacheLabel: string = "From cache";
  public static readonly writtenToCacheLabel: string = "Written to cache";
  public static readonly newInputLabel: string = "New";
  public static readonly tokensOutLabel: string = "Tokens out";
  public static readonly reasoningLabel: string = "Reasoning";
  public static readonly costLabel: string = "Cost";
  public static readonly contextLabel: string = "Context";
  public static readonly timeWorkedLabel: string = "Time worked";
  public static readonly timeInBackgroundLabel: string = "Time in background";
  public static readonly quietReplyLabel: string = "No text";
  public static readonly latestQuestionLabel: string = "Last question from another program";
  public static readonly noTokensReportedLabel: string = "No token counts";
  public static readonly noTokensReportedText: string = "The provider reported no token counts for this reply.";
  public static readonly noTokensReportedByAnyText: string = "The provider reported no token counts for these replies.";
  public static readonly fullPercent: number = 100;
  public static readonly planPeriods: ReadonlyMap<PlanWindowName, string> = new Map([
    [PlanWindowName.FiveHour, "these 5 hours"],
    [PlanWindowName.Daily, "today"],
    [PlanWindowName.Weekly, "this week"],
    [PlanWindowName.Monthly, "this month"],
    [PlanWindowName.Yearly, "this year"]
  ]);
  public static readonly planWindowLabels: Readonly<Record<PlanWindowName, string>> = {
    [PlanWindowName.FiveHour]: "5-hour",
    [PlanWindowName.Daily]: "Daily",
    [PlanWindowName.Weekly]: "Weekly",
    [PlanWindowName.WeeklyOpus]: "Weekly Opus",
    [PlanWindowName.WeeklySonnet]: "Weekly Sonnet",
    [PlanWindowName.Monthly]: "Monthly",
    [PlanWindowName.Yearly]: "Yearly",
    [PlanWindowName.MonthlyPremiumRequests]: "Monthly premium requests",
    [PlanWindowName.MonthlyChatRequests]: "Monthly chat requests",
    [PlanWindowName.MonthlyCompletions]: "Monthly completions",
    [PlanWindowName.WeeklyCredits]: "Weekly credits",
    [PlanWindowName.MonthlyCredits]: "Monthly credits",
    [PlanWindowName.Credits]: "Credits",
    [PlanWindowName.Quota]: "Quota"
  };
  public static readonly planWindowShortLabels: Readonly<Record<PlanWindowName, string>> = {
    [PlanWindowName.FiveHour]: "5h",
    [PlanWindowName.Daily]: "Day",
    [PlanWindowName.Weekly]: "Week",
    [PlanWindowName.WeeklyOpus]: "Opus week",
    [PlanWindowName.WeeklySonnet]: "Sonnet week",
    [PlanWindowName.Monthly]: "Month",
    [PlanWindowName.Yearly]: "Year",
    [PlanWindowName.MonthlyPremiumRequests]: "Premium",
    [PlanWindowName.MonthlyChatRequests]: "Chat",
    [PlanWindowName.MonthlyCompletions]: "Completions",
    [PlanWindowName.WeeklyCredits]: "Credits week",
    [PlanWindowName.MonthlyCredits]: "Credits month",
    [PlanWindowName.Credits]: "Credits",
    [PlanWindowName.Quota]: "Quota"
  };
  public static readonly planWindowListLabels: Readonly<Record<PlanWindowName, string>> = {
    [PlanWindowName.FiveHour]: "5-hour",
    [PlanWindowName.Daily]: "day",
    [PlanWindowName.Weekly]: "week",
    [PlanWindowName.WeeklyOpus]: "Opus week",
    [PlanWindowName.WeeklySonnet]: "Sonnet week",
    [PlanWindowName.Monthly]: "month",
    [PlanWindowName.Yearly]: "year",
    [PlanWindowName.MonthlyPremiumRequests]: "premium",
    [PlanWindowName.MonthlyChatRequests]: "chat",
    [PlanWindowName.MonthlyCompletions]: "completions",
    [PlanWindowName.WeeklyCredits]: "credits week",
    [PlanWindowName.MonthlyCredits]: "credits month",
    [PlanWindowName.Credits]: "credits",
    [PlanWindowName.Quota]: "quota"
  };
  public static readonly usedUpStateLabel: string = "used up";
  public static readonly partLimitWindows: readonly PlanWindowName[] = [PlanWindowName.FiveHour, PlanWindowName.Daily, PlanWindowName.WeeklyOpus,
    PlanWindowName.WeeklySonnet, PlanWindowName.MonthlyPremiumRequests, PlanWindowName.MonthlyChatRequests, PlanWindowName.MonthlyCompletions];
  public static readonly noProviderUsageLabel: string = "no usage reported";
  public static readonly providerPartSeparator: string = ", ";
  public static readonly replyErrorGlyph: IconName = "error";
  public static readonly unsentMessageTitle: string = "Couldn't send a message";
  public static readonly leadingMentionPattern: RegExp = /^@([^\s,:;]+)/u;
  public static readonly cancelReplyLabel: string = "Stop";
  public static readonly startNewSessionLabel: string = "Start a new session";
  public static readonly programFocusOrigin: FocusOrigin = "program";
  public static readonly personAuthorId: string = "person";
  public static readonly teammateColorHashOffset: number = 2166136261;
  public static readonly teammateColorHashPrime: number = 16777619;
  public static readonly historyEstimate: number = 160;
  public static readonly historyHeldRows: number = 1_000;
  public static readonly stretchLength: number = 25;
  public static readonly joinedRepliesReach: number = Resources.historyHeldRows - Resources.messagePageSize;
  public static readonly unreadRepliesNote: string = "The replies before these aren't read yet, so they aren't counted.";
  public static readonly unreadLaterRepliesNote: string = "The replies after these aren't read yet, so they aren't counted.";
  public static readonly unreadRepliesAroundNote: string = "The replies before and after these aren't read yet, so they aren't counted.";
  public static readonly tooManyRepliesNote: string = "There are more replies here than TeamRun reads at once. Only these are counted, and Copy takes only these.";
  public static readonly historyReadAhead: number = 8_000;
  public static readonly shapeBlockLength: number = 100;
  public static readonly shapeTextLength: number = 2_000;
  public static readonly shapesReadMilliseconds: number = 3_000;
  public static readonly dragBarsRestMilliseconds: number = 100;
  public static readonly dragBarsPerParagraph: number = 4;
  public static readonly dragBarsGap: number = 6;
  public static readonly dragBarsLetterWidth: number = 0.5;
  public static readonly dragBarsLeastWidth: number = 40;
  public static readonly dragBarsBubbleShare: number = 0.7;
  public static readonly dragBarsBubblePadding: number = 16;
  public static readonly dragBarsBubbleEdges: number = 52;
  public static readonly dragBarsReplyEdges: number = 42;
  public static readonly historyWarmUpTag: string = "nol-teamrun-history-warm-up";
  public static readonly historyWarmUpQuestion: string = "Warm up";
  public static readonly historyWarmUpReply: string = "Warm up with `code`, **bold** and a list:\n\n- one\n- two";
  public static readonly youLabel: string = "You";
  public static readonly organizationRecipientsLabel: string = "Recipients";
  public static readonly organizationRecipientNoReply: string = "No reply yet";
  public static readonly organizationRecipientStatusLabels: Readonly<Record<MessageStatus, string>> = {
    [MessageStatus.Pending]: "Queued",
    [MessageStatus.Running]: "Replying",
    [MessageStatus.AwaitingApproval]: Resources.awaitingApprovalLabel,
    [MessageStatus.Completed]: "Replied",
    [MessageStatus.Failed]: "Failed",
    [MessageStatus.Moved]: "Replying",
    [MessageStatus.Cancelled]: "Stopped",
    [MessageStatus.Interrupted]: "Interrupted"
  };
  public static readonly organizationChooseTarget: string = "Choose whom to message.";
  public static readonly organizationLeadersTitle: string = "All leaders and your direct reports";
  public static readonly organizationLeadersChat: string = "Chat with all leaders and your direct reports";
  public static readonly organizationEveryoneTitle: string = "Everyone";
  public static readonly organizationDeletedDepartment: string = "Deleted unit";
  public static readonly organizationRemovedTeammate: string = "Removed teammate";
  public static readonly organizationLeftDraftGone: string = "a removed teammate";
  public static readonly organizationLeftDraftPut: string = "Put in the message box";
  public static readonly organizationLeftDraftNotPut: string = "The message couldn't be saved in the box, so it stays here.";
  public static readonly organizationGroupIcon: IconName = "forum";
  public static readonly senderChatGone: string = "from a deleted chat";
  public static readonly wakeChatGone: string = "A deleted chat";
  public static readonly wakeNamesSeparator: string = ", ";
  public static readonly wakeOutcomeSeparator: string = " · ";
  public static readonly lastNameSeparator: string = " and ";
  public static readonly wakeNoReplyName: string = "No reply";
  public static readonly wakeTeammateName: string = "A teammate";
  public static readonly wakeMessageWord: string = "Message";
  public static readonly sentChatGone: string = "in a deleted chat";
  public static readonly sentToggleChatGone: string = "to a deleted chat";
  public static readonly sentTeammateName: string = "a teammate";
  public static readonly sentToWord: string = "To";
  public static readonly replyToWords: string = "Reply to";
  public static readonly replyFromWord: string = "From";
  public static readonly sentSendTool: string = "teamrun_send_message";
  public static readonly sentReportTool: string = "teamrun_message_report";
  public static readonly sentChatIdField: string = "chat_id";
  public static readonly sentTeammateIdField: string = "teammate_id";
  public static readonly sentTextField: string = "text";
  public static readonly sentOrganizationIdField: string = "organization_id";
  public static readonly sentResultField: string = "sent";
  public static readonly sentRegionLabel: string = "Message sent";
  public static readonly backgroundStepTool: string = "teamrun_run_in_background";
  public static readonly toolStepWords: ReadonlyMap<string, ToolStepWords> = new Map([
    ["teamrun_list_projects", new ToolStepWords("Listing the projects", "Listed the projects", "list the projects")],
    ["teamrun_list_chats", new ToolStepWords("Listing the chats", "Listed the chats", "list the chats")],
    ["teamrun_list_messages", new ToolStepWords("Reading a chat's messages", "Read a chat's messages", "read a chat's messages")],
    ["teamrun_read_content", new ToolStepWords("Reading the rest of a long text", "Read the rest of a long text", "read the rest of a long text")],
    ["teamrun_read_cut", new ToolStepWords("Reading the rest of a list", "Read the rest of a list", "read the rest of a list")],
    ["teamrun_list_approvals", new ToolStepWords("Listing the approvals", "Listed the approvals", "list the approvals")],
    ["teamrun_list_providers", new ToolStepWords("Listing the providers", "Listed the providers", "list the providers")],
    ["teamrun_check_provider", new ToolStepWords("Checking a provider's sign-in", "Checked a provider's sign-in", "check a provider's sign-in")],
    ["teamrun_list_teammates", new ToolStepWords("Listing the teammates", "Listed the teammates", "list the teammates")],
    ["teamrun_own_settings", new ToolStepWords("Reading its own settings", "Read its own settings", "read its own settings")],
    ["teamrun_list_reminders", new ToolStepWords("Listing its reminders", "Listed its reminders", "list its reminders")],
    ["teamrun_open_panel", new ToolStepWords("Opening a panel", "Opened a panel", "open a panel")],
    ["teamrun_close_panel", new ToolStepWords("Closing a panel", "Closed a panel", "close a panel")],
    ["teamrun_open_project", new ToolStepWords("Opening a project", "Opened a project", "open a project")],
    ["teamrun_forget_project", new ToolStepWords("Removing a project", "Removed a project", "remove a project")],
    ["teamrun_create_chat", new ToolStepWords("Starting a chat", "Started a chat", "start a chat")],
    ["teamrun_rename_chat", new ToolStepWords("Renaming a chat", "Renamed a chat", "rename a chat")],
    ["teamrun_move_chat", new ToolStepWords("Moving a chat", "Moved a chat", "move a chat")],
    ["teamrun_archive_chat", new ToolStepWords("Archiving a chat", "Archived a chat", "archive a chat")],
    ["teamrun_unarchive_chat", new ToolStepWords("Taking a chat back from the archive", "Took a chat back from the archive",
      "take a chat back from the archive")],
    ["teamrun_delete_chat", new ToolStepWords("Deleting a chat", "Deleted a chat", "delete a chat")],
    ["teamrun_add_teammate_to_chat", new ToolStepWords("Adding a teammate to a chat", "Added a teammate to a chat", "add a teammate to a chat")],
    ["teamrun_remove_teammate_from_chat", new ToolStepWords("Removing a teammate from a chat", "Removed a teammate from a chat",
      "remove a teammate from a chat")],
    ["teamrun_attach_chat_folder", new ToolStepWords("Attaching a folder to a chat", "Attached a folder to a chat", "attach a folder to a chat")],
    ["teamrun_add_chat_folder", new ToolStepWords("Adding a folder to a chat", "Added a folder to a chat", "add a folder to a chat")],
    ["teamrun_remove_chat_folder", new ToolStepWords("Removing a folder from a chat", "Removed a folder from a chat", "remove a folder from a chat")],
    ["teamrun_send_message", new ToolStepWords("Sending a message", "Sent a message", "send a message")],
    ["teamrun_message_report", new ToolStepWords("Sending a message", "Sent a message", "send a message")],
    ["teamrun_reset_session", new ToolStepWords("Resetting a session", "Reset a session", "reset a session")],
    ["teamrun_move_command_to_background", new ToolStepWords("Moving a command to the background", "Moved a command to the background",
      "move a command to the background")],
    ["teamrun_answer_person", new ToolStepWords("Answering you", "Answered you", "answer you")],
    ["teamrun_take_waiting_messages", new ToolStepWords("Taking in waiting messages", "Took in waiting messages", "take in waiting messages")],
    ["teamrun_give_issue", new ToolStepWords("Giving a teammate an issue", "Gave a teammate an issue", "give a teammate an issue")],
    ["teamrun_flag_for_person", new ToolStepWords("Adding a flag", "Added a flag", "add a flag")],
    ["teamrun_remove_flag", new ToolStepWords("Removing a flag", "Removed a flag", "remove a flag")],
    ["teamrun_cancel_reminder", new ToolStepWords("Cancelling a reminder", "Cancelled a reminder", "cancel a reminder")],
    ["teamrun_set_chat_settings", new ToolStepWords("Changing a teammate's settings in a chat", "Changed a teammate's settings in a chat",
      "change a teammate's settings in a chat")],
    ["teamrun_propose_automation", new ToolStepWords("Suggesting an automation", "Suggested an automation", "suggest an automation")],
    ["teamrun_organization_place", new ToolStepWords("Reading its place in the organization", "Read its place in the organization",
      "read its place in the organization")],
    ["teamrun_read_organization", new ToolStepWords("Reading the organization", "Read the organization", "read the organization")],
    ["teamrun_start_sub_agent", new ToolStepWords("Starting a sub-agent", "Started a sub-agent", "start a sub-agent")],
    ["teamrun_wait_sub_agents", new ToolStepWords("Waiting for sub-agents", "Waited for sub-agents", "wait for sub-agents")],
    ["teamrun_stop_sub_agent", new ToolStepWords("Stopping a sub-agent", "Stopped a sub-agent", "stop a sub-agent")],
    [Resources.backgroundStepTool, new ToolStepWords("Starting a background task", "Started a background task", "start a background task")],
    ["teamrun_cancel_replies", new ToolStepWords("Stopping a chat's replies", "Stopped a chat's replies", "stop a chat's replies")],
    ["teamrun_create_teammate", new ToolStepWords("Adding a teammate", "Added a teammate", "add a teammate")],
    ["teamrun_update_teammate", new ToolStepWords("Changing a teammate", "Changed a teammate", "change a teammate")],
    ["teamrun_move_teammates", new ToolStepWords("Moving teammates to another provider", "Moved teammates to another provider",
      "move teammates to another provider")],
    ["teamrun_delete_teammate", new ToolStepWords("Deleting a teammate", "Deleted a teammate", "delete a teammate")],
    ["teamrun_create_organization", new ToolStepWords("Creating an organization", "Created an organization", "create an organization")],
    ["teamrun_rename_organization", new ToolStepWords("Renaming an organization", "Renamed an organization", "rename an organization")],
    ["teamrun_move_organization", new ToolStepWords("Moving an organization", "Moved an organization", "move an organization")],
    ["teamrun_delete_organization", new ToolStepWords("Deleting an organization", "Deleted an organization", "delete an organization")],
    ["teamrun_create_unit_type", new ToolStepWords("Creating a unit type", "Created a unit type", "create a unit type")],
    ["teamrun_rename_unit_type", new ToolStepWords("Renaming a unit type", "Renamed a unit type", "rename a unit type")],
    ["teamrun_delete_unit_type", new ToolStepWords("Deleting a unit type", "Deleted a unit type", "delete a unit type")],
    ["teamrun_create_unit", new ToolStepWords("Creating a unit", "Created a unit", "create a unit")],
    ["teamrun_update_unit", new ToolStepWords("Changing a unit", "Changed a unit", "change a unit")],
    ["teamrun_move_unit", new ToolStepWords("Moving a unit", "Moved a unit", "move a unit")],
    ["teamrun_delete_unit", new ToolStepWords("Deleting a unit", "Deleted a unit", "delete a unit")],
    ["teamrun_place_teammate", new ToolStepWords("Placing a teammate in an organization", "Placed a teammate in an organization",
      "place a teammate in an organization")],
    ["teamrun_remove_teammate_from_organization", new ToolStepWords("Removing a teammate from an organization", "Removed a teammate from an organization",
      "remove a teammate from an organization")],
    ["git_status", new ToolStepWords("Checking the Git status", "Checked the Git status", "check the Git status")],
    ["git_diff", new ToolStepWords("Reading the changes", "Read the changes", "read the changes")],
    ["git_log", new ToolStepWords("Reading the commits", "Read the commits", "read the commits")],
    ["git_branches", new ToolStepWords("Listing the branches", "Listed the branches", "list the branches")],
    ["git_stage", new ToolStepWords("Staging changes", "Staged changes", "stage changes")],
    ["git_unstage", new ToolStepWords("Unstaging changes", "Unstaged changes", "unstage changes")],
    ["git_create_branch", new ToolStepWords("Creating a branch", "Created a branch", "create a branch")],
    ["git_switch_branch", new ToolStepWords("Switching the branch", "Switched the branch", "switch the branch")],
    ["git_commit", new ToolStepWords("Committing changes", "Committed changes", "commit changes")],
    ["git_push", new ToolStepWords("Pushing commits", "Pushed commits", "push commits")],
    ["git_pull", new ToolStepWords("Pulling commits", "Pulled commits", "pull commits")],
    ["git_github_read", new ToolStepWords("Reading from GitHub", "Read from GitHub", "read from GitHub")],
    ["git_github_pr_checks", new ToolStepWords("Reading a pull request's checks", "Read a pull request's checks", "read a pull request's checks")],
    ["git_github_pr_create", new ToolStepWords("Opening a pull request", "Opened a pull request", "open a pull request")],
    ["terminal_list", new ToolStepWords("Listing the terminals", "Listed the terminals", "list the terminals")],
    ["terminal_read", new ToolStepWords("Reading a terminal", "Read a terminal", "read a terminal")],
    ["terminal_open", new ToolStepWords("Opening a terminal", "Opened a terminal", "open a terminal")],
    ["terminal_run", new ToolStepWords("Running a command in a terminal", "Ran a command in a terminal", "run a command in a terminal")],
    ["terminal_write", new ToolStepWords("Sending keys to a terminal", "Sent keys to a terminal", "send keys to a terminal")],
    ["terminal_interrupt", new ToolStepWords("Interrupting a terminal", "Interrupted a terminal", "interrupt a terminal")],
    ["terminal_close", new ToolStepWords("Closing a terminal", "Closed a terminal", "close a terminal")],
    ["computer_list_displays", new ToolStepWords("Listing the displays", "Listed the displays", "list the displays")],
    ["computer_list_apps", new ToolStepWords("Listing the apps", "Listed the apps", "list the apps")],
    ["computer_request_apps", new ToolStepWords("Asking to use apps", "Asked to use apps", "ask to use apps")],
    ["computer_screenshot", new ToolStepWords("Taking a screenshot", "Took a screenshot", "take a screenshot")],
    ["computer_zoom", new ToolStepWords("Zooming in on the screen", "Zoomed in on the screen", "zoom in on the screen")],
    ["computer_read_window", new ToolStepWords("Reading a window", "Read a window", "read a window")],
    ["computer_click", new ToolStepWords("Clicking on the screen", "Clicked on the screen", "click on the screen")],
    ["computer_scroll", new ToolStepWords("Scrolling on the screen", "Scrolled on the screen", "scroll on the screen")],
    ["computer_move", new ToolStepWords("Moving the pointer", "Moved the pointer", "move the pointer")],
    ["computer_drag", new ToolStepWords("Dragging on the screen", "Dragged on the screen", "drag on the screen")],
    ["computer_type", new ToolStepWords("Typing on the computer", "Typed on the computer", "type on the computer")],
    ["computer_key", new ToolStepWords("Pressing keys", "Pressed keys", "press keys")],
    ["computer_batch", new ToolStepWords("Doing several steps on the screen", "Did several steps on the screen", "do several steps on the screen")]
  ]);
  public static readonly ownToolPattern: RegExp = /^mcp__teamrun__([a-z_]+)$/;
  public static readonly mcpServerField: string = "server";
  public static readonly namedRecipients: number = 3;
  public static readonly wakeLostText: string = "TeamRun restarted before the work sent there ended.";
  public static readonly wakeChatDeletedText: string = "The chat was deleted before the work sent there ended.";
  public static readonly wakeTaskLostText: string = "TeamRun restarted before it ended.";
  public static readonly wakeCommandLostText: string = "TeamRun restarted before it ended, so it was stopped.";
  public static readonly workSeparator: string = " · ";
  public static readonly timeJoint: string = "· ";
  public static readonly workStopped: string = "Stopped";
  public static readonly workFailed: string = "Failed";
  public static readonly workDidNotComeBack: string = "Didn't come back";
  public static readonly workCompletedTask: string = "completed";
  public static readonly workExitPattern: RegExp = /^exited with code (-?\d+)$/u;
  public static readonly workSignalPattern: RegExp = /^was ended by (\S+)$/u;
  public static readonly workUnstartedPattern: RegExp = /^couldn't run: /u;
  public static readonly workTaskPattern: RegExp = /^ended as (\w+)$/u;
  public static readonly wakeOldTaskLabel: string = "A sub-agent or background task of this chat ended";
  public static readonly wakeRepliesLabel: string = "The message received";
  public static readonly wakeNoReplyLabel: string = "Why no reply came back";
  public static readonly wakeTasksLabel: string = "The background work that ended";
  public static readonly wakeCommandOutputLabel: string = "The task's last lines";
  public static readonly wakeSubAgentResultLabel: string = "The sub-agent's summary";
  public static readonly wakeReminderLabel: string = "The reminder";
  public static readonly wakeTaskLostLabel: string = "Why it didn't end";
  public static readonly thinkingLabel: string = "Thinking…";
  public static readonly savingCheckpointLabel: string = "Saving a checkpoint…";
  public static readonly compactingLabel: string = "Compacting context…";
  public static readonly stoppingLabel: string = "Stopping…";
  public static readonly waitingTurnWord: string = "Waiting";
  public static readonly waitingGoingNote: string = "This message is being sent.";
  public static readonly waitingNoticeIcon: IconName = "pause_circle";
  public static readonly waitingNoticesLabel: string = "Waiting for Resume";
  public static readonly waitingNoticeState: string = " · Waits for Resume";
  public static readonly waitingForTurnLabel: string = "Waiting for its turn";
  public static readonly didNotStartLabel: string = "Did not start";
  public static readonly runningCommandLabel: string = "Running a command";
  public static readonly endedCommandLabel: string = "Ran a command";
  public static readonly stepLabel: string = "Step";
  public static readonly showLessLabel: string = "Show less";
  public static readonly stepGlyphs: Readonly<Record<StepCategory, IconName>> = {
    [StepCategory.Command]: "terminal",
    [StepCategory.Edit]: "edit_document",
    [StepCategory.Read]: "description",
    [StepCategory.Search]: "search",
    [StepCategory.Thought]: "psychology",
    [StepCategory.Other]: "build"
  };
  public static readonly detailGlyphs: Readonly<Partial<Record<DetailKind, IconName>>> = {
    [DetailKind.Error]: "error",
    [DetailKind.Note]: "info"
  };
  public static readonly textGlyph: IconName = "notes";
  public static readonly planStepStatuses: Readonly<Record<ReplyPlanStepStatus, PlanStepStatus>> = {
    [ReplyPlanStepStatus.Pending]: PlanStepStatus.Pending,
    [ReplyPlanStepStatus.InProgress]: PlanStepStatus.InProgress,
    [ReplyPlanStepStatus.Completed]: PlanStepStatus.Completed
  };
  public static readonly subAgentStatuses: Readonly<Record<SubAgentStatus, ToolCallStatus>> = {
    [SubAgentStatus.Running]: ToolCallStatus.Running,
    [SubAgentStatus.Completed]: ToolCallStatus.Succeeded,
    [SubAgentStatus.Failed]: ToolCallStatus.Failed,
    [SubAgentStatus.Stopped]: ToolCallStatus.Cancelled
  };
  public static readonly browserStepPhases: Readonly<Record<ToolCallStatus, BrowserStepPhase>> = {
    [ToolCallStatus.Pending]: BrowserStepPhase.Running,
    [ToolCallStatus.AwaitingPermission]: BrowserStepPhase.Running,
    [ToolCallStatus.AwaitingAnswer]: BrowserStepPhase.Running,
    [ToolCallStatus.Running]: BrowserStepPhase.Running,
    [ToolCallStatus.Succeeded]: BrowserStepPhase.Done,
    [ToolCallStatus.Failed]: BrowserStepPhase.Failed,
    [ToolCallStatus.Cancelled]: BrowserStepPhase.Failed,
    [ToolCallStatus.Denied]: BrowserStepPhase.Denied
  };
  public static readonly subAgentField: string = "subAgent";
  public static readonly subAgentTeammateField: string = "subAgentTeammate";
  public static readonly subAgentModeField: string = "subAgentMode";
  public static readonly subAgentCappedFromField: string = "subAgentCappedFrom";
  public static readonly approvalCutNote: string = "Part of this request is nested too deeply to show. If you allow it, the tool gets all of it.";
  public static readonly stepCutNote: string = "Part of this step is nested too deeply to keep, so TeamRun left it out.";
  public static readonly stepOutputFields: readonly string[] = ["output", "rawOutput"];
  public static readonly unreadableStepGlyph: IconName = "info";
  public static readonly askReasonField: string = "askReason";
  public static readonly askReasonLabel: string = "Why you're asked";
  public static readonly approvalPartialNote: string = "Part of this request isn't shown here. If you allow it, the tool gets all of it.";
  public static readonly approvalLineBreakText: string = "\\u{000A}";
  public static readonly approvalInputField: string = "input";
  public static readonly approvalInputLabel: string = "Input";
  public static readonly approvalToolField: string = "tool";
  public static readonly approvalPlainToolName: RegExp = /^[a-z]+$/u;
  public static readonly approvalMessageField: string = "message";
  public static readonly approvalServerField: string = "server";
  public static readonly approvalArgumentsField: string = "arguments";
  public static readonly approvalOtherFieldsField: string = "otherFields";
  public static readonly approvalCodexCommandKind: string = "commandExecution";
  public static readonly approvalFileChangeKind: string = "fileChange";
  public static readonly approvalUnnamedProvider: string = "The provider";
  public static readonly runCommandPrefix: string = "Run command: ";
  public static readonly approvalSummaryPrefixes: ReadonlyMap<string, string> =
    new Map([["command", Resources.runCommandPrefix], ["reason", "Apply file changes: "]]);
  public static readonly approvalToolCallField: string = "toolCall";
  public static readonly approvalRawInputField: string = "rawInput";
  public static readonly approvalCwdField: string = "cwd";
  public static readonly approvalBashTool: string = "Bash";
  public static readonly approvalDescriptionField: string = "description";
  public static readonly approvalChangesField: string = "changes";
  public static readonly approvalPathField: string = "path";
  public static readonly approvalChangeKindField: string = "kind";
  public static readonly approvalDiffField: string = "diff";
  public static readonly approvalChangeVerbs: ReadonlyMap<string, string> =
    new Map([["add", "Add"], ["delete", "Delete"], ["update", "Edit"], ["move", "Move"]]);
  public static readonly approvalOtherChangeVerb: string = "Change";
  public static readonly approvalFileTextLabels: ReadonlyMap<string, string> = new Map([["content", "Content"],
    ["oldText", "Old text"], ["newText", "New text"], ["old_text", "Old text"], ["new_text", "New text"],
    ["old_string", "Old text"], ["new_string", "New text"]]);
  public static readonly approvalInputLabels: ReadonlyMap<string, string> = new Map([...Resources.approvalFileTextLabels,
    ["terminal_id", "Terminal"], ["text", "Text"]]);
  public static readonly approvalTypedLabel: string = "Text";
  public static readonly approvalTerminalIdField: string = "terminal_id";
  public static readonly approvalKeysField: string = "keys";
  public static readonly approvalSendKeysTool: RegExp = /(?:^|[^A-Za-z0-9])terminal_write(?![A-Za-z0-9_])/u;
  public static readonly approvalRoutingTool: string = "mcp";
  public static readonly approvalRoutingInputs: ReadonlyMap<string, string> = new Map([["tool", "args"]]);
  public static readonly approvalRoutedInputs: ReadonlyMap<string, string> = new Map([["tool_name", "tool_input"], ["ToolName", "Arguments"]]);
  public static readonly terminalModule: string = "terminal";
  public static readonly terminalNameLabel: string = "Terminal";
  public static readonly terminalKeysLabel: string = "Keys";
  public static readonly stepTerminalIdField: string = "terminalId";
  public static readonly stepTerminalTitleField: string = "terminalTitle";
  public static readonly unnamedTerminal: string = "a terminal";
  public static readonly approvalTimeLimitTools: readonly string[] = [Resources.approvalBashTool, "PowerShell"];
  public static readonly approvalTimeLimitField: string = "timeout";
  public static readonly approvalTimeLimitLabel: string = "Time limit";
  public static readonly approvalFurtherPermissionsField: string = "additionalPermissions";
  public static readonly approvalFurtherPermissionsLabel: string = "Further permissions";
  public static readonly approvalNetworkField: string = "network";
  public static readonly approvalEnabledField: string = "enabled";
  public static readonly approvalNetworkAccess: string = "network access";
  public static readonly approvalUnnamedKinds: readonly string[] = ["commandExecution", "fileChange", "elicitation", "execute"];
  public static readonly approvalTerminalNativeKind: string = "execute";
  public static readonly approvalVariablesField: string = "env";
  public static readonly approvalVariableLabel: string = "Variable";
  public static readonly approvalNameLabels: Readonly<Record<string, string>> = {
    [Resources.approvalMessageField]: "Message",
    [Resources.approvalServerField]: "Server",
    [Resources.approvalToolField]: "Tool"
  };
  public static readonly approvalFieldLabels: Readonly<Record<string, string>> = {
    [Resources.approvalCwdField]: "Folder",
    grantRoot: "Folder it can write in",
    description: "Description",
    reason: "Reason"
  };
  public static readonly approvalPlumbingFields: readonly string[] = ["toolCallId", "sessionUpdate", "_meta"];
  public static readonly approvalCallFields: readonly string[] = [...Resources.approvalPlumbingFields, "kind", "status", Resources.approvalRawInputField];
  public static readonly approvalCallArgumentsField: string = "args";
  public static readonly approvalCallTitleField: string = "title";
  public static readonly approvalCallContentField: string = "content";
  public static readonly approvalCallLocationsField: string = "locations";
  public static readonly approvalContentTypeField: string = "type";
  public static readonly approvalContentDiffType: string = "diff";
  public static readonly approvalContentTextField: string = "text";
  public static readonly approvalContentOldTextField: string = "oldText";
  public static readonly approvalEditPathNames: readonly string[] = ["path", "filepath", "file"];
  public static readonly approvalEditOldNames: readonly string[] = ["oldtext", "oldstring", "oldstr"];
  public static readonly approvalEditNewNames: readonly string[] = ["newtext", "newstring", "newstr", "content", "contents"];
  public static readonly approvalFieldSeparators: RegExp = /[_-]/gu;
  public static readonly approvalContentNewTextField: string = "newText";
  public static readonly approvalUpdateChangeKind: string = "update";
  public static readonly approvalKnownFields: readonly string[] = [...Object.keys(Resources.approvalNameLabels), Resources.approvalInputField,
    Resources.approvalArgumentsField, Resources.approvalOtherFieldsField, Resources.askReasonField, Resources.subAgentField, Resources.subAgentTeammateField,
    Resources.subAgentModeField, Resources.subAgentCappedFromField, Resources.approvalChangesField, "sessionId", "options",
    ...Resources.approvalPlumbingFields];
  public static readonly approvalCommandField: string = "command";
  public static readonly approvalPlanField: string = "plan";
  public static readonly approvalPlanStepsField: string = "Steps";
  public static readonly planHiddenParts: readonly RegExp[] = [
    /^[ \t>*+\-\d.)]*\[(?:[^[\]\\]|\\[\s\S])+\]:/mu,
    /&(?!(?:amp|lt|gt|quot|apos|nbsp);)(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);/iu,
    /!\[/u,
    /\[\s*\]\(/u,
    /\]\(\s*</u,
    /\]\(\s*(?!(?:https?|mailto|file):)[a-z][a-z\d+.\-]+:(?!\d)/iu,
    /^[ \t>*+\-\d.)]*(?:`{3,}[ \t]*[^\s`]+[ \t]+[^\s`]|~{3,}[ \t]*[^\s~]\S*[ \t]+\S)/mu
  ];
  public static readonly planLinkStart: string = "](";
  public static readonly planLinkLength: number = 999;
  public static readonly openingParenthesis: string = "(";
  public static readonly closingParenthesis: string = ")";
  public static readonly planLinkTitle: RegExp = /\s["'(]/u;
  public static readonly planTableDelimiter: RegExp = /^[ \t>]*\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/u;
  public static readonly planTableEdges: RegExp = /^[ \t>]*\|?|\|$/gu;
  public static readonly planTableCellEnd: RegExp = /(?<!\\)\|/u;
  public static readonly planAsWrittenNote: string = "Shown as written, since formatting would hide part of this plan.";
  public static readonly approvalRawCommandFields: readonly string[] = [Resources.approvalCommandField, "CommandLine", "command_line"];
  public static readonly activityChildrenStep: number = 20;
  public static readonly gradualTextLength: number = 12_288;
  public static readonly paragraphSeparator: string = ProtocolResources.paragraphSeparator;
  public static readonly paragraphBreak: RegExp = /\n\s*\n/;
  public static readonly reducedMotionQuery: string = "(prefers-reduced-motion: reduce)";
  public static readonly accentProperty: string = "--nol-accent";
  public static readonly styleAttribute: string = "style";
  public static readonly borderColorPattern: RegExp = /^#[0-9A-Fa-f]{6}$/;
  public static readonly sentenceEnd: RegExp = /[.!?][*_~`]*(?=\s|$)/;
  public static readonly instructionCodeLanguages: readonly string[] = ["markdown"];
  public static readonly preloadedCodeLanguages: readonly string[] = ["ts", "bash", "json", "js", "python", "diff", "yaml", "html", "css"];
  public static readonly markdownEscapePattern: RegExp = /\\([!-/:-@[-`{-~])/g;
  public static readonly markdownBlockMarkPattern: RegExp = /^(?:[ \t]*(?:#{1,6}\s+|>\s?|[-*+]\s+(?:\[[ xX]\]\s+)?|\d{1,9}[.)]\s+))+/;
  public static readonly markdownQuoteMarkPattern: RegExp = /^[ \t]*>\s?/;
  public static readonly markdownQuoteMark: string = ">";
  public static readonly markdownCellMark: string = "|";
  public static readonly markdownEscapedCellMark: string = "\\|";
  public static readonly markdownCellPattern: RegExp = /(?<!\\)\|/;
  public static readonly markdownRowEdgePattern: RegExp = /^\||(?<!\\)\|$/g;
  public static readonly markdownTableRulePattern: RegExp = /^(?=.*\|)[ \t]*\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;
  public static readonly markdownFenceOpenPattern: RegExp = /^[ \t]*(`{3,}|~{3,})/;
  public static readonly markdownFenceClosePattern: RegExp = /^[ \t]*(`{3,}|~{3,})[ \t]*$/;
  public static readonly markdownEscapeBase: number = 0xe000;
  public static readonly markdownEscapedPattern: RegExp = /[\ue000-\ue07f]/g;
  public static readonly markdownHeldCodePattern: RegExp = /\ue080(\d+)\ue081/g;
  public static readonly markdownEscapeMark: string = "\\";
  public static readonly markdownCodeSpanPattern: RegExp = /(?<!`)(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g;
  public static readonly markdownCodeFencePattern: RegExp = /^`+|`+$/g;
  public static readonly markdownCodeSpacePattern: RegExp = /^ (?=[\s\S]*\S)([\s\S]*) $/;
  public static readonly markdownFencePattern: RegExp = /^ {0,3}(`{3,}|~{3,})/;
  public static readonly markdownIndentedCodePattern: RegExp = /^(?: {4}|\t)/;
  public static readonly markdownLiteralPattern: RegExp = /(?<!`)(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)|!?\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])|<[^<>\s]+>|\b(?:[a-z][a-z\d+.-]*:\/\/|www\.)\S+/gi;
  public static readonly fileTargetPattern: RegExp = /`([^`\n]+)`|\]\(([^)\s]+)\)/gu;
  public static readonly markdownOpenLiteralPattern: RegExp = /`|\[[^\]]*(?:\]|\]\([^)]*|\]\[[^\]]*)?$|<[^<>\s]*$/;
  public static readonly markdownPunctuationPattern: RegExp = /[!-/:-@[-`{-~]/g;
  public static readonly markdownPunctuationEscape: string = "\\$&";
  public static readonly chatLinkScheme: string = "teamrun-chat";
  public static readonly chatLinkPrefix: string = `${Resources.chatLinkScheme}:`;
  public static readonly chatIdTail: number = 37;
  public static readonly chatIdPattern: RegExp = /(?<![\w\-/\\.:@#])[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}(?![\w\-/\\]|\.\w)/gi;
  public static readonly markdownLinkPatterns: readonly RegExp[] = [
    /!\[([^\]]*)\](?:\([^)]*\)|\[[^\]]*\])/g,
    /\[([^\]]+)\](?:\([^)]*\)|\[[^\]]*\])/g,
    /<((?:https?|mailto):[^<>\s]+)>/g
  ];
  public static readonly markdownEmphasisPatterns: readonly RegExp[] = [
    /\*\*(?=\S)([\s\S]*?\S)\*\*/g,
    /(?<![\p{L}\p{N}_])__(?=\S)([\s\S]*?\S)__(?![\p{L}\p{N}_])/gu,
    /~~(?=\S)([\s\S]*?\S)~~/g,
    /\*(?=\S)([\s\S]*?\S)\*/g,
    /(?<![\p{L}\p{N}_])_(?=\S)([\s\S]*?\S)_(?![\p{L}\p{N}_])/gu
  ];
  public static readonly bodyLinkPattern: RegExp = new RegExp([
    "\\[[^\\]]+\\]\\([^)]+\\)", "\\b(?:https?|ftp)://\\S", "\\bmailto:\\S", "\\bwww\\.\\S", "[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+",
    "\\b[a-z\\d-]+\\.(?:(?:com|org|net|edu|gov|info|biz|pro|web|shop)\\b|[a-z]{2}/)"
  ].join("|"), "iu");
  public static readonly markdownMarkedText: string = "$1";
  public static readonly projectRootMarker: string = ".";
  public static readonly toolField: string = "tool";
  public static readonly titleField: string = "title";
  public static readonly toolUseIdField: string = "toolUseId";
  public static readonly movableField: string = "movable";
  public static readonly isErrorField: string = "isError";
  public static readonly deniedField: string = "denied";
  public static readonly exitCodeField: string = "exitCode";
  public static readonly commandStatusField: string = "status";
  public static readonly endedStepStatuses: readonly string[] = ["completed", "failed", "declined"];
  public static readonly failedStepStatuses: readonly string[] = ["failed"];
  public static readonly declinedStepStatus: string = "declined";
  public static readonly itemTypeField: string = "itemType";
  public static readonly imageGenerationItemType: string = "imageGeneration";
  public static readonly savedPathField: string = "savedPath";
  public static readonly storedPathField: string = "storedPath";
  public static readonly browserToolPrefix: string = "browser_";
  public static readonly browserNavigateTool: string = "browser_navigate";
  public static readonly browserClickTool: string = "browser_click";
  public static readonly browserTypeTool: string = "browser_type";
  public static readonly browserPressKeyTool: string = "browser_press_key";
  public static readonly browserPageField: string = "page";
  public static readonly browserElementField: string = "element";
  public static readonly browserUrlField: string = "url";
  public static readonly browserNameField: string = "name";
  public static readonly browserIsSecretField: string = "isSecret";
  public static readonly browserKeyField: string = "key";
  public static readonly browserActionField: string = "action";
  public static readonly browserTextField: string = "text";
  public static readonly browserLineReads: ReadonlyMap<string, LowRiskReadWords> = new Map([
    ["browser_snapshot", new LowRiskReadWords("read", "read the page")],
    ["browser_screenshot", new LowRiskReadWords("took a screenshot of", "took a screenshot")],
    ["browser_console", new LowRiskReadWords("read the console of", "read the console")],
    ["browser_wait_for", new LowRiskReadWords("waited on", "waited")]
  ]);
  public static readonly staleFailureCode: string = "Stale";
  public static readonly deniedFailureCode: string = "Denied";
  public static readonly browserStaleReferenceCode: string = "browser.staleReference";
  public static readonly browserOriginRefusedCode: string = "browser.originRefused";
  public static readonly browserSchemePattern: RegExp = /^[a-z][a-z0-9+.-]*:\/\//iu;
  public static readonly browserUnnamedElement: string = "an element";
  public static readonly browserThePage: string = "the page";
  public static readonly browserDeniedNote: string = "you denied it";
  public static readonly permissionDetailLines: number = 12;
  public static readonly controlAppAction: string = "computer-use.controlApp";
  public static readonly appRequestIdentityLabel: string = "identity";
  public static readonly appRequestReasonLabel: string = "reason";
  public static readonly appRequestWarningLabel: string = "warning";
  public static readonly appRequestNeededLabels: readonly string[] = ["app", Resources.appRequestIdentityLabel, "tier", Resources.appRequestReasonLabel];
  public static readonly appRequestLabels: ReadonlyMap<string, string> = new Map([
    ["app", "App"],
    [Resources.appRequestIdentityLabel, "Program"],
    ["publisher", "From"],
    ["tier", "What it can do"],
    [Resources.appRequestReasonLabel, "Reason"]
  ]);
  public static readonly appRequestValues: ReadonlyMap<string, ReadonlyMap<string, string>> = new Map([
    ["publisher", new Map([["none", "unknown"]])],
    ["tier", new Map([["ViewOnly", "See it only"], ["ClickOnly", "Click and scroll only"], ["Full", "Click, type and use keys"]])]
  ]);
  public static readonly appRequestWarningIcon: IconName = "warning";
  public static readonly browserLowRisk: string = "Low";
  public static readonly browserLowRiskNote: string = "low risk, allowed";
  public static readonly browserAllowedEarlierNote: string = "allowed earlier";
  public static readonly browserDeniedEarlierNote: string = "denied earlier";
  public static readonly browserModeAllowedNote: string = "allowed by the teammate's mode";
  public static readonly browserDeniedUnaskedNote: string = "denied without asking";
  public static readonly browserAllowedDecisions: readonly string[] = ["AllowedOnce", "AllowedAlways"];
  public static readonly browserAnsweredDecisions: readonly string[] = ["AllowedOnce", "AllowedAlways", "Denied", "DeniedAlways"];
  public static readonly browserDecisionNotes: ReadonlyMap<string, string> = new Map([
    ["AllowedOnce", "you allowed it"],
    ["AllowedAlways", "you allowed it from now on"],
    ["Denied", Resources.browserDeniedNote],
    ["DeniedAlways", "you denied it from now on"],
    ["Expired", "nobody answered"],
    ["Withdrawn", "stopped before an answer"],
    ["TakenOver", "you typed it yourself"]
  ]);
  public static readonly browserHiddenNote: string = "hidden";
  public static readonly stepWaitingNote: string = "waiting for your answer";
  public static readonly browserNotAllowedNote: string = "not an allowed site";
  public static readonly browserStepSeparator: string = " \u00b7 ";
  public static readonly lowRiskLead: string = "Low risk, allowed without asking: ";
  public static readonly lowRiskIcon: IconName = "verified_user";
  public static readonly chatPageNotShown: string = "Couldn't bring the chat's page forward.";
  public static readonly imageDataField: string = "imageData";
  public static readonly mediaTypeField: string = "mediaType";
  public static readonly failureField: string = "failure";
  public static readonly failureTypeField: string = "type";
  public static readonly usageLimitFailure: string = "usageLimitExceeded";
  public static readonly failureMessageField: string = "message";
  public static readonly sourceField: string = "source";
  public static readonly workingTreeSource: string = "workingTree";
  public static readonly handOffSource: string = "handOff";
  public static readonly usageHandedOffGlyph: IconName = "arrow_forward";
  public static readonly usageStoppedGlyph: IconName = "info";
  public static readonly waitingGlyph: IconName = "pan_tool";
  public static readonly waitingChatGone: string = "a deleted chat";
  public static readonly waitingLineWaits: string = " is waiting for your answer, ";
  public static readonly waitingLineWaited: string = " waited for your answer, ";
  public static readonly requestOutOfSightLabel: string = "Waiting for your answer";
  public static readonly requestSightInset: number = 24;
  public static readonly requestSightMargin: string = `-${Resources.requestSightInset}px 0px`;
  public static readonly requestOverProperty: string = "--nol-teamrun-request-over";
  public static readonly requestRoomProperty: string = "--nol-teamrun-request-room";
  public static readonly requestRoomClass: string = "nol-teamrun-gives-room";
  public static readonly scrollDownKeys: readonly string[] = ["ArrowDown", "PageDown", "End", " "];
  public static readonly keyTakersSelector: string = "input, textarea, select, [contenteditable]";
  public static readonly spaceTakersSelector: string = "button, summary, [role='button']";
  public static readonly ownScrolls: readonly string[] = ["auto", "scroll"];
  public static readonly answerLineKinds: readonly ApprovalKind[] = [ApprovalKind.Command, ApprovalKind.FileChange, ApprovalKind.Tool];
  public static readonly answerLineHeadings: Readonly<Record<ApprovalKind, string | null>> = {
    [ApprovalKind.Command]: "Run a command",
    [ApprovalKind.FileChange]: "Change files",
    [ApprovalKind.Tool]: "Use a tool",
    [ApprovalKind.Plan]: Resources.approvalHeadings[ApprovalKind.Plan],
    [ApprovalKind.Question]: "Answer a question",
    [ApprovalKind.Permission]: null
  };
  public static readonly answerLineIdPrefix: string = "nol-teamrun-answer-line-";
  public static readonly waitingRowIdPrefix: string = "nol-teamrun-waiting-row-";
  public static readonly waitingRowNameSuffix: string = "-name";
  public static readonly todayChatSuffix: string = "-chat";
  public static readonly answerLineWordsSuffix: string = "-words";
  public static readonly answerLineCardSuffix: string = "-card";
  public static readonly answerLineLabelSuffix: string = "-line";
  public static readonly answerLineCardFocusSelector: string = `${Resources.questionControlSelector}, nol-permission-card`;
  public static readonly answerLineCardAnswerSelector: string = ".nol-permission-card-answer";
  public static readonly answerLineNextSelector: string = ".nol-teamrun-answer-toggle[data-nol-teamrun-answerable]";
  public static readonly answerLineHistorySelector: string = "nol-teamrun-history";
  public static readonly moreRequestsSelector: string = ".nol-teamrun-waiting-more";
  public static readonly namedAnswerKinds: readonly ApprovalKind[] = [ApprovalKind.Command, ApprovalKind.Question];
  public static readonly answerLineGuardMilliseconds: number = 500;
  public static readonly heldKeys: readonly string[] = ["Enter", " "];
  public static readonly answerLineBreaks: RegExp = /(?<!\s)\s*\n\s*/gu;
  public static readonly answerLineBreakText: string = " ";
  public static readonly posixShellCall: RegExp = /^(?:[^\s'"]*\/)?(?:bash|zsh|sh)(?:\.exe)?\s+-l?c\s+((?:'[^']*'|"(?:\\[^]|[^"\\])*"|\\[^]|[^\s'"\\])+\\?)\s*$/u;
  public static readonly powerShellCall: RegExp =
    /^(?:"[^"]*[\\/]|[^\s'"]*[\\/])?(?:pwsh|powershell)(?:\.exe)?"?(?:\s+-(?:nologo|noprofile))*\s+-(?:command|c)\s+([^]+)$/iu;
  public static readonly cmdShellCall: RegExp = /^(?:"[^"]*[\\/]|[^\s'"]*[\\/])?cmd(?:\.exe)?"?(?:\s+\/[dsq])*\s+\/[ck]\s+([^]+)$/iu;
  public static readonly shellQuotedWord: RegExp = /^(?:'[^']*'|"(?:\\[^]|[^"\\])*"|[^\s'"\\])+$/u;
  public static readonly shellWordParts: RegExp = /'([^']*)'|"((?:\\[^]|[^"\\])*)"|\\([^])/gu;
  public static readonly shellDoubleQuotedEscapes: RegExp = /\\([$`"\\\n])/gu;
  public static readonly folderSeparator: RegExp = /^[\\/]$/u;
  public static readonly answerLineSpace: string = " ";
  public static readonly answerLineSpaces: RegExp = /( )/u;
  public static readonly answerLineReview: string = "Review";
  public static readonly answerLineAnswer: string = "Answer";
  public static readonly answerLineClosedGlyph: IconName = "chevron_right";
  public static readonly answerLineFolderGlyph: IconName = "folder";
  public static readonly answerLineFolder: string = "Folder";
  public static readonly answerLineRunSuffix: string = "-run";
  public static readonly waitingNoteAttribute: string = "data-nol-teamrun-note";
  public static readonly requestLineSelector: string = `[${Resources.waitingNoteAttribute}]`;
  public static readonly answeredRunAttribute: string = "data-nol-teamrun-run";
  public static readonly answerLineFolderSuffix: string = "-folder";
  public static readonly answerLineOpenGlyph: IconName = "keyboard_arrow_down";
  public static readonly answerLineRiskGlyphs: Readonly<Record<PermissionRisk, IconName>> = {
    [PermissionRisk.Low]: "info",
    [PermissionRisk.Medium]: "warning",
    [PermissionRisk.High]: "report"
  };
  public static readonly answerLineCut: string = "Part of it can't be shown";
  public static readonly answerLineRefused: string = "Answered before yours arrived";
  public static readonly answerLineOutcomes: Readonly<Record<ApprovalOutcome, Readonly<Record<ApprovalScope, string | null>>>> = {
    [ApprovalOutcome.Approved]: { [ApprovalScope.Once]: "Allowed once", [ApprovalScope.Session]: null, [ApprovalScope.Always]: "Always allowed" },
    [ApprovalOutcome.Denied]: { [ApprovalScope.Once]: "Denied", [ApprovalScope.Session]: null, [ApprovalScope.Always]: "Always denied" }
  };
  public static readonly answeredPlans: Readonly<Record<ApprovalOutcome, string>> = {
    [ApprovalOutcome.Approved]: "Approved",
    [ApprovalOutcome.Denied]: "Not approved"
  };
  public static readonly answeredAllowed: string = "Allowed";
  public static readonly answeredDenied: string = "Denied";
  public static readonly answeredRequest: string = "request";
  public static readonly tallyDeniedByTeamRun: string = "denied by TeamRun";
  public static readonly answeredNouns: Readonly<Record<ApprovalKind, string>> = {
    [ApprovalKind.Command]: "command",
    [ApprovalKind.FileChange]: "file change",
    [ApprovalKind.Tool]: "tool call",
    [ApprovalKind.Plan]: "plan",
    [ApprovalKind.Question]: Resources.answeredRequest,
    [ApprovalKind.Permission]: Resources.answeredRequest
  };
  public static readonly answeredByYou: string = " by you";
  public static readonly answerLineQuestionOutcomes: Readonly<Record<ApprovalStatus, string>> = {
    [ApprovalStatus.Pending]: "Asked",
    [ApprovalStatus.Approved]: "Answered",
    [ApprovalStatus.Denied]: "Skipped",
    [ApprovalStatus.Cancelled]: "Withdrawn"
  };
  public static readonly steeredIntoField: string = ProtocolResources.steeredIntoField;
  public static readonly wakeSource: string = ProtocolResources.wakeSource;
  public static readonly wakeSourceMessageField: string = ProtocolResources.wakeSourceMessageField;
  public static readonly resumeSource: string = "resume";
  public static readonly sustainSource: string = "sustain";
  public static readonly sustainStoppedField: string = "stopped";
  public static readonly sustainCarriedField: string = "carried";
  public static readonly sustainReadsField: string = "reads";
  public static readonly sustainSessionField: string = "session";
  public static readonly sustainFullField: string = "full";
  public static readonly sustainResetsAtField: string = "resetsAt";
  public static readonly sustainMoveLabel: string = "About this move";
  public static readonly sustainShowMove: string = "Show details";
  public static readonly sustainHideMove: string = "Hide details";
  public static readonly sustainHandoverLabel: string = "What the handover carried";
  public static readonly sustainHandoverHeading: string = "The handover, the new session's first prompt";
  public static readonly sustainShowHandover: string = "Show handover";
  public static readonly sustainHideHandover: string = "Hide handover";
  public static readonly terminalStepTools: readonly string[] = ["terminal_run", "terminal_write"];
  public static readonly commandTools: readonly string[] = ["Bash", "PowerShell"];
  public static readonly readTools: readonly string[] = ["Read"];
  public static readonly searchTools: readonly string[] = ["Glob", "Grep", "WebSearch", "WebFetch", "webSearch"];
  public static readonly acpReadKinds: readonly string[] = ["read"];
  public static readonly acpSearchKinds: readonly string[] = ["search", "fetch"];
  public static readonly acpToolCallIdField: string = "toolCallId";
  public static readonly clockIntervalMilliseconds: number = 1000;
  public static readonly flashMilliseconds: number = 1600;
  public static readonly jumpMarkRoom: number = 12;
  public static readonly viewMoveEvents: readonly string[] = ["wheel", "touchstart", "pointerdown", "keydown"];
  public static readonly positionSaveMilliseconds: number = 2000;
  public static readonly shownFileCount: number = 3;
  public static readonly editedFilesGlyph: IconName = "edit_document";
  public static readonly addedChangeKind: string = "add";
  public static readonly deletedChangeKind: string = "delete";
  public static readonly movedChangeKind: string = "move";
  public static readonly addedFileLabel: string = "Added";
  public static readonly deletedFileLabel: string = "Deleted";
  public static readonly movedFileLabel: string = "Moved";
  public static readonly editedFileLabel: string = "Edited";
  public static readonly slash: string = "/";
  public static readonly backslash: string = "\\";
  public static readonly linkedPathTrailingSeparatorsPattern: RegExp = /[\\/]+$/u;
  public static readonly linkedPathLeadingSeparatorsPattern: RegExp = /^[\\/]+/u;
  public static readonly diffAddedPrefix: string = "+";
  public static readonly diffRemovedPrefix: string = "-";
  public static readonly diffContextPrefix: string = " ";
  public static readonly expandDiffLabel: string = "Expand diff";
  public static readonly collapseDiffLabel: string = "Collapse diff";
  public static readonly enableWordWrapLabel: string = "Enable word wrap";
  public static readonly disableWordWrapLabel: string = "Disable word wrap";
  public static readonly wordWrapIcon: IconName = "wrap_text";
  public static readonly teammatesDocumentName: string = "teamrun.teammates";
  public static readonly teammatesDocumentInstance: string = "teammates";
  public static readonly teammatesViewIcon: IconName = "group";
  public static readonly automationsDocumentName: string = "teamrun.automations";
  public static readonly automationsDocumentInstance: string = "automations";
  public static readonly automationsViewIcon: IconName = "event_repeat";
  public static readonly organizationDocumentName: string = "teamrun.organization";
  public static readonly organizationDocumentInstance: string = "my-organization";
  public static readonly organizationOldDocumentInstance: string = "organization";
  public static readonly organizationUnloadedTime: string = "1970-01-01T00:00:00.000Z";
  public static readonly organizationViewIcon: IconName = "lan";
  public static readonly providersDocumentName: string = "teamrun.providers";
  public static readonly providersDocumentInstance: string = "providers";
  public static readonly providersViewIcon: IconName = "key";
  public static readonly mcpServersDocumentName: string = "teamrun.mcpServers";
  public static readonly abilitiesPageName: string = "teamrun.abilities";
  public static readonly apiKeysPageName: string = "teamrun.apiKeys";
  public static readonly instructionsPageName: string = "teamrun.instructions";
  public static readonly scratchFoldersPageName: string = "teamrun.scratchFolders";
  public static readonly privateFoldersPageName: string = "teamrun.privateFolders";
  public static readonly lightCheckTextSelector: string = "nol-teamrun-work-check p";
  public static readonly lightCheckSelector: string = "nol-teamrun-work-check";
  public static readonly checkLookAttribute: string = "data-check-look";
  public static readonly windowsPlatformPrefix: string = "Win";
  public static readonly trashName: string = ProtocolResources.trashNameOf(navigator.platform);
  public static readonly scratchFoldersTitle: string = "Scratch folders";
  public static readonly scratchFoldersExplanation: string = "Each chat has a folder where its teammates keep the files they make for themselves. "
    + `Cleaning one moves its files to the ${Resources.trashName}; the chat stays.`;
  public static readonly scratchFoldersEmpty: string = "No chat's scratch folder holds anything.";
  public static readonly scratchChatColumn: string = "Chat, size and last use";
  public static readonly scratchSizeColumn: string = "Size";
  public static readonly scratchChangedColumn: string = "Last change";
  public static readonly scratchReplyRunning: string = "Reply running";
  public static readonly scratchTodayLabel: string = "Today";
  public static readonly scratchShowContentsLabel: string = "Show contents…";
  public static readonly scratchChatLimit: number = 10;
  public static readonly checkboxSelector: string = "nol-checkbox";
  public static readonly scratchBoxSelector: string = "input[type=checkbox]";
  public static readonly clickMoveLimit: number = 4;
  public static readonly rangeSelectionType: string = "Range";
  public static readonly scratchRowLimit: number = 200;
  public static readonly scratchFolderTitle: string = "Scratch folder";
  public static readonly scratchExplanation: string = "Teammates keep the scripts, notes and other files they make for themselves in this chat here. "
    + "TeamRun removes the folder with the chat.";
  public static readonly scratchEmpty: string = "This folder is empty.";
  public static readonly scratchEmptyShort: string = "Empty";
  public static readonly scratchChooseAllLabel: string = "Choose all";
  public static readonly scratchCountingLabel: string = "Counting…";
  public static readonly scratchUnknownSize: string = "Unknown";
  public static readonly scratchShortcutLabel: string = "Shortcut";
  public static readonly scratchShortcutKinds: Readonly<Record<Exclude<LinkTargetKind, LinkTargetKind.Gone>, string>> = {
    [LinkTargetKind.File]: "file",
    [LinkTargetKind.Folder]: "folder",
    [LinkTargetKind.Unknown]: "place"
  };
  public static readonly shortPathStart: string = "…";
  public static readonly shortPathNames: number = 2;
  public static readonly scratchItemRefused: string = `The ${Resources.trashName} didn't take it.`;
  public static readonly scratchUnnamedTeammate: string = "A teammate";
  public static readonly scratchMoveAllLabel: string = `Move all to ${Resources.trashName}…`;
  public static readonly scratchMoveAllTitle: string = `Move everything to the ${Resources.trashName}?`;
  public static readonly scratchMoveConfirmLabel: string = `Move to ${Resources.trashName}`;
  public static readonly scratchNamedLimit: number = 3;
  public static readonly unusedFilesTitle: string = "Files without a chat";
  public static readonly unusedFilesExplanation: string = "No chat uses these files. They may be all that is left of a chat, so look before you remove them. "
    + "TeamRun never removes them by itself.";
  public static readonly unusedFilesColumn: string = "Files, size and last change";
  public static readonly unusedFilesLabels: Readonly<Record<UnusedFilesKind, string>> = {
    [UnusedFilesKind.Attachments]: "Message files",
    [UnusedFilesKind.ChatFolders]: "Work folders",
    [UnusedFilesKind.Scratch]: "Scratch folders",
    [UnusedFilesKind.Pages]: "Pages"
  };
  public static readonly unusedRowButtonSelector: string = ".nol-teamrun-scratch-chat-action button";
  public static readonly unusedCheckpointsLabel: string = "Checkpoints";
  public static readonly unusedCheckpointsNoFolder: string = "Folder not known";
  public static readonly unusedCheckpointsDeleteLabel: string = "Delete…";
  public static readonly unusedCheckpointsDeleteTitle: string = "Delete these checkpoints?";
  public static readonly unusedCheckpointsDeleted: string = "Checkpoints deleted.";
  public static readonly unusedFinishLabel: string = "Finish…";
  public static readonly unusedFinishTitle: string = "Finish putting files back?";
  public static readonly unusedFinishConfirmLabel: string = "Finish";
  public static readonly unusedFinishFailedTitle: string = "TeamRun couldn't finish";
  public static readonly unusedGiveUpLabel: string = "Delete anyway…";
  public static readonly unusedGiveUpTitle: string = "Delete these checkpoints without finishing?";
  public static readonly unusedRestoreStopped: string = "TeamRun stopped while putting files back here";
  public static readonly unusedNamedFiles: number = 3;
  public static readonly unusedNamesSeparator: string = ", ";
  public static readonly scratchRulesTitle: string = "Cleanup rules";
  public static readonly scratchUnusedTitle: string = "Unused chats";
  public static readonly scratchUnusedText: string = "Clean the folder of a chat nobody has used for this many days.";
  public static readonly scratchUnusedLabel: string = "Clean after";
  public static readonly scratchUnusedField: string = "Days";
  public static readonly scratchUnusedUnit: string = "days";
  public static readonly scratchUnusedLimit: number = 3_650;
  public static readonly scratchLimitTitle: string = "Total size";
  public static readonly scratchLimitText: string = "Keep all scratch folders together under this size, cleaning the chats used longest ago first.";
  public static readonly scratchLimitLabel: string = "Keep under";
  public static readonly scratchLimitField: string = "Gigabytes";
  public static readonly scratchLimitUnit: string = "GB";
  public static readonly scratchLimitLimit: number = 100_000;
  public static readonly scratchAutomaticTitle: string = "Clean automatically";
  public static readonly scratchAutomaticText: string = "Follow these rules once a day. When this is off, they are followed only when you choose Clean now.";
  public static readonly scratchNowTitle: string = "Clean now";
  public static readonly scratchNowLabel: string = "Clean now…";
  public static readonly scratchNoRuleText: string = "Choose a rule first.";
  public static readonly scratchPlanningText: string = "Counting what these rules would move…";
  public static readonly scratchNothingPlannedText: string = "These rules would move nothing now.";
  public static readonly instructionsTitle: string = "Instructions";
  public static readonly instructionsExplanation: string = "The texts TeamRun adds to what each teammate receives. "
    + "Edit a text to change it for every teammate; locked texts tell a teammate who really sent a message, so they can't change.";
  public static readonly instructionsSearchLabel: string = "Search instructions";
  public static readonly instructionSaveKey: string = "Mod+Enter";
  public static readonly resetAllInstructionsLabel: string = "Reset all edits";
  public static readonly instructionColumn: string = "Instruction";
  public static readonly instructionActionsColumn: string = "Actions";
  public static readonly instructionDefault: string = "Default";
  public static readonly instructionEdited: string = "Edited";
  public static readonly instructionLocked: string = "Locked";
  public static readonly instructionEditedGlyph: IconName = "circle";
  public static readonly instructionLockGlyph: IconName = "lock";
  public static readonly instructionDefaultChangedLabel: string = "default changed";
  public static readonly instructionMatchesInText: string = "Matches in the text";
  public static readonly instructionLockedNote: string = "TeamRun keeps this text so a teammate can tell who really sent a message.";
  public static readonly instructionResetLabel: string = "Reset";
  public static readonly instructionKeepMineLabel: string = "Keep mine";
  public static readonly instructionUseDefaultLabel: string = "Use the new default";
  public static readonly instructionMineTitle: string = "Your text";
  public static readonly instructionNewDefaultTitle: string = "New default, changes marked";
  public static readonly instructionsEmpty: string = "No instruction matches.";
  public static readonly instructionDiscardTitle: string = "Discard changes";
  public static readonly instructionDiscardQuestion: string = "Discard the changes to this text?";
  public static readonly instructionDiscardLabel: string = "Discard";
  public static readonly apiKeyReferencePrefix: string = "teamrun.apiKey";
  public static readonly apiKeyVendorNames: Readonly<Record<ApiKeyVendor, string>> = {
    [ApiKeyVendor.Anthropic]: "Anthropic", [ApiKeyVendor.OpenAI]: "OpenAI"
  };
  public static readonly apiKeysAddTitle: string = "Add an API key";
  public static readonly apiKeysListTitle: string = "Your API keys";
  public static readonly apiKeyVendorLabel: string = "Vendor";
  public static readonly apiKeyNameLabel: string = "Name";
  public static readonly apiKeyNameHint: string = "How the key is listed and chosen for a provider.";
  public static readonly apiKeyValueLabel: string = "Key";
  public static readonly apiKeyValueHint: string =
    "Saved encrypted, protected by your system's secret store, and passed only to the providers set to use it. TeamRun never shows it again.";
  public static readonly addApiKeyLabel: string = "Add key";
  public static readonly maskedApiKey: string = "••••••••";
  public static readonly noApiKeys: string = "No API keys yet.";
  public static readonly readingApiKeys: string = "Reading the API keys…";
  public static readonly apiKeyUnused: string = "No provider uses it.";
  public static readonly apiKeyVendorDropped: string = "Not used: TeamRun no longer offers this vendor";
  public static readonly renameApiKeyLabel: string = "Rename";
  public static readonly providerApiKeyLabel: string = "Signs in with";
  public static readonly providerOwnSignInOption: string = "Its own sign-in";
  public static readonly abilitiesProviderLabel: string = "Provider";
  public static readonly abilitiesNoProviders: string = "TeamRun hasn't read its providers yet.";
  public static readonly abilityGroupChats: string = "Chats";
  public static readonly abilityGroupChoices: string = "Choices";
  public static readonly abilityGroupModes: string = "Modes and approvals";
  public static readonly abilityGroupReply: string = "In a reply";
  public static readonly abilityGroupSubAgents: string = "Sub-agents and tasks";
  public static readonly abilityGroupMcpServers: string = "MCP servers";
  public static readonly abilityGroupSignIn: string = "Sign-in and install";
  public static readonly abilityGroupCommands: string = "/ commands";
  public static readonly blankStartPattern: RegExp = /^(?:[ \t]*\r?\n)+/;
  public static readonly openBlockPatterns: readonly RegExp[] = [
    /^[ \t]*(?:`{3}|~{3})|^[^\n]*\n[ \t]*[|:=-][ \t|:=-]*(?:\r?\n|$)/,
    Resources.markdownBlockMarkPattern,
    Resources.markdownIndentedCodePattern
  ];
  public static readonly sentenceEnds: string = ".!?";
  public static readonly mcpServersDocumentInstance: string = "mcpServers";
  public static readonly mcpServersViewIcon: IconName = "hub";
  public static readonly computerUseGrantsDocumentName: string = "teamrun.computerUseGrants";
  public static readonly computerUseGrantsDocumentInstance: string = "computerUseGrants";
  public static readonly computerUseGrantsViewIcon: IconName = "desktop_windows";
  public static readonly outsideDocumentName: string = "teamrun.outsideConnection";
  public static readonly outsideDocumentInstance: string = "outsideConnection";
  public static readonly outsideViewIcon: IconName = "hub";
  public static readonly changesViewName: string = "teamrun.changes";
  public static readonly changesTitle: string = "Edited files";
  public static readonly changesViewIcon: IconName = "difference";
  public static readonly activityViewName: string = "teamrun.activity";
  public static readonly activityTitle: string = "Activity";
  public static readonly activityViewIcon: IconName = "list_alt";
  public static readonly planViewName: string = "teamrun.plan";
  public static readonly planTitle: string = "Plan";
  public static readonly planHeading: RegExp = /^\s*(?:#{1,6}(?:\s|$)|(?![-*+]\s|\d{1,9}[.)]\s)\S[^\n]*\n {0,3}(?:=+|-+)[ \t]*\r?(?:\n|$))/u;
  public static readonly plansTitle: string = "Plans";
  public static readonly planNotApproved: string = "Not approved";
  public static readonly planApproved: string = "Approved";
  public static readonly approvePlanLabel: string = "Approve plan";
  public static readonly moveToBackgroundLabel: string = "Move to background";
  public static readonly columnWidth: number = 55;
  public static readonly columnWidthProperty: string = "--nol-teamrun-column-width";
  public static readonly liveStepRunningLabel: string = "Running";
  public static readonly planViewIcon: IconName = "checklist";
  public static readonly backgroundTasksViewName: string = "teamrun.backgroundTasks";
  public static readonly pagesViewName: string = "teamrun.pages";
  public static readonly pagesTitle: string = "Pages";
  public static readonly pagesViewIcon: IconName = "web_asset";
  public static readonly backgroundTasksTitle: string = "Background tasks";
  public static readonly backgroundTasksViewIcon: IconName = "pending_actions";
  public static readonly noBackgroundTasksText: string = "No background tasks in this chat.";
  public static readonly noRunningTasksText: string = "No background tasks are running.";
  public static readonly noChatOpenText: string = "No chat open.";
  public static readonly backgroundTasksIdPrefix: string = "nol-teamrun-tasks-";
  public static readonly composerReachIdPrefix: string = "nol-teamrun-composer-reach-";
  public static readonly backgroundTasksHeadingLevel: number = 3;
  public static readonly runningTasksTitle: string = "Running";
  public static readonly remindersTitle: string = "Reminders";
  public static readonly reminderRowIdPrefix: string = "nol-teamrun-reminder-";
  public static readonly reminderTextLabel: string = "Reminder";
  public static readonly reminderRepeats: string = "Repeats";
  public static readonly reminderRefreshMilliseconds: number = 60_000;
  public static readonly anyScheduleValue: string = "*";
  public static readonly workdaySchedule: string = "1-5";
  public static readonly scheduleNumber: RegExp = /^\d+$/u;
  public static readonly schedulePart: RegExp = /^(?:\*|(\d+)-(\d+))(?:\/(\d+))?$/u;
  public static readonly minutesPerHour: number = 60;
  public static readonly hoursPerDay: number = 24;
  public static readonly daysPerWeek: number = 7;
  public static readonly minuteUnit: string = "minute";
  public static readonly hourUnit: string = "hour";
  public static readonly dayUnit: string = "day";
  public static readonly workdayUnit: string = "weekday";
  public static readonly weekUnit: string = "week";
  public static readonly monthUnit: string = "month";
  public static readonly backgroundEndedMinimum: number = 1000;
  public static readonly finishedTasksTitle: string = "Finished";
  public static readonly finishedToggleSelector: string = ".tasks-finished .tasks-toggle";
  public static readonly closedTaskGroupsStorageKey: string = "teamrun.closedTaskGroups";
  public static readonly closedTodayGroupsStorageKey: string = "teamrun.closedTodayGroups";
  public static readonly closedAutomationSectionsStorageKey: string = "teamrun.closedAutomationSections";
  public static readonly finishedTasksShown: number = 10;
  public static readonly listFollowDistance: number = 120;
  public static readonly backgroundTaskPageSize: number = 100;
  public static readonly showMoreTasksLabel: string = "Show more";
  public static readonly deleteFinishedTasksLabel: string = "Delete finished tasks";
  public static readonly deleteFinishedTasksIcon: IconName = "delete";
  public static readonly deleteFinishedTaskTitle: string = "Delete this finished task?";
  public static readonly deleteFinishedTaskText: string =
    "This task and its output will be permanently deleted from this chat. Running tasks and chat messages will stay.";
  public static readonly deleteFinishedTasksText: string =
    "These tasks and their output will be permanently deleted from this chat. Running tasks and chat messages will stay.";
  public static readonly taskCommandLines: number = 8;
  public static readonly taskOutputLines: number = 16;
  public static readonly taskRoomProperty: string = "--nol-teamrun-tasks-room";
  public static readonly taskPartSelector: string = "[data-nol-teamrun-task], .tasks-header";
  public static readonly taskFocusSelector: string = "[data-nol-teamrun-task] :is(.nol-tool-call-quiet-toggle, .reminder-toggle), .tasks-toggle[aria-expanded=false], .tasks-empty";
  public static readonly clearFinishedPlansIcon: IconName = "clear_all";
  public static readonly clearFinishedPlansLabel: string = "Clear finished plans";
  public static readonly plansHeadingLevel: number = 3;
  public static readonly taskToggleSelector: string = ".nol-tool-call-quiet-toggle, .reminder-toggle";
  public static readonly subAgentsViewName: string = "teamrun.subAgents";
  public static readonly subAgentsTitle: string = "Sub-agents";
  public static readonly subAgentsViewIcon: IconName = "device_hub";
  public static readonly noSubAgentsText: string = "No sub-agents in this chat.";
  public static readonly subAgentsIdPrefix: string = "nol-teamrun-sub-agents-";
  public static readonly openTranscriptLabel: string = "Open transcript";
  public static readonly backgroundSubAgentLabel: string = "Background";
  public static readonly stopSubAgentLabel: string = "Stop sub-agent";
  public static readonly subAgentStepSelector: string = "li.sub-agent-step";
  public static readonly subAgentStatusGlyphs: Readonly<Record<SubAgentStatus, IconName>> = {
    [SubAgentStatus.Running]: "progress_activity",
    [SubAgentStatus.Completed]: "check_circle",
    [SubAgentStatus.Failed]: "error",
    [SubAgentStatus.Stopped]: "block"
  };
  public static readonly subAgentEndLabels: Readonly<Record<SubAgentStatus, string | null>> = {
    [SubAgentStatus.Running]: null,
    [SubAgentStatus.Completed]: null,
    [SubAgentStatus.Failed]: "Failed",
    [SubAgentStatus.Stopped]: "Cancelled"
  };
  public static readonly compactCountFormat: Intl.NumberFormatOptions = { notation: "compact", maximumFractionDigits: 1 };
  public static readonly taskIdAttribute: string = "data-nol-teamrun-task";
  public static readonly taskMarkMilliseconds: number = 1600;
  public static readonly runningWorkSeparator: string = ", ";
  public static readonly taskTitleLength: number = 200;
  public static readonly menuSelector: string = "nol-menu";
  public static readonly taskScrollBlock: ScrollLogicalPosition = "nearest";
  public static readonly providerFormScrollBlock: ScrollLogicalPosition = "nearest";
  public static readonly taskCommandLanguage: string = "shell";
  public static readonly noChangesText: string = "No files were edited in this chat.";
  public static readonly noFolderChangesText: string = "No files changed in this chat's folder.";
  public static readonly noActivityText: string = "No activity in this chat.";
  public static readonly noPlanText: string = "No plans in this chat.";
  public static readonly replyPanelTitles: Readonly<Record<ReplyPanel, string>> = {
    [ReplyPanel.Activity]: Resources.activityTitle,
    [ReplyPanel.Changes]: Resources.changesTitle,
    [ReplyPanel.Plan]: Resources.plansTitle,
    [ReplyPanel.SubAgents]: Resources.subAgentsTitle
  };
  public static readonly replyPanelEmptyTexts: Readonly<Record<ReplyPanel, string>> = {
    [ReplyPanel.Activity]: Resources.noActivityText,
    [ReplyPanel.Changes]: Resources.noChangesText,
    [ReplyPanel.Plan]: Resources.noPlanText,
    [ReplyPanel.SubAgents]: Resources.noSubAgentsText
  };
  public static readonly replyPanelPages: Readonly<Record<ReplyPanel, MethodName>> = {
    [ReplyPanel.Activity]: MethodName.MessageActivityPage,
    [ReplyPanel.Changes]: MethodName.MessageChangesPage,
    [ReplyPanel.Plan]: MethodName.MessagePlanPage,
    [ReplyPanel.SubAgents]: MethodName.MessageSubAgentsPage
  };
  public static readonly replyHistoryLoading: string = "Loading…";
  public static readonly replyHistoryRetry: string = "Retry";
  public static readonly replyHistoryUnreadable: string = "TeamRun can't read some messages of this chat.";
  public static readonly replyPageSize: number = 50;
  public static readonly replyEdgeRows: number = 10;
  public static readonly replyEstimate: number = 120;
  public static readonly replyRefreshDelay: number = 120;
  public static readonly changedDetailsLimit: number = 1_000;
  public static readonly showArchivedChatsCommand: string = "teamrun.showArchivedChats";
  public static readonly showArchivedChatsTitle: string = "Show archived chats";
  public static readonly showTeammatesCommand: string = "teamrun.showTeammates";
  public static readonly showTeammatesTitle: string = "Manage teammates";
  public static readonly showAutomationsCommand: string = "teamrun.showAutomations";
  public static readonly showAutomationsTitle: string = `Manage ${ProtocolResources.automationsWord}`;
  public static readonly showOrganizationChatCommand: string = "teamrun.showOrganizationChat";
  public static readonly showOrganizationChatTitle: string = "Show organization chat";
  public static readonly hideOrganizationChatCommand: string = "teamrun.hideOrganizationChat";
  public static readonly hideOrganizationChatTitle: string = "Hide organization chat";
  public static readonly showProvidersCommand: string = "teamrun.showProviders";
  public static readonly showProvidersTitle: string = "Manage providers";
  public static readonly showMcpServersCommand: string = "teamrun.showMcpServers";
  public static readonly showMcpServersTitle: string = "Manage MCP servers";
  public static readonly showComputerUseGrantsCommand: string = "teamrun.showComputerUseGrants";
  public static readonly showComputerUseGrantsTitle: string = "Manage computer use";
  public static readonly showOutsideSessionsCommand: string = "teamrun.showOutsideSessions";
  public static readonly showOutsideSessionsTitle: string = "Connect outside agents";
  public static readonly showDataFolderCommand: string = "teamrun.showDataFolder";
  public static readonly showDataFolderTitle: string = "Show data folder";
  public static readonly openDocumentationCommand: string = "teamrun.openDocumentation";
  public static readonly openDocumentationTitle: string = "TeamRun documentation";
  public static readonly openDocumentationIcon: IconName = "open_in_new";
  public static readonly documentationLink: string = "https://teamrun.noldova.dev/";
  public static readonly dataFolderIcon: IconName = "folder_open";
  public static readonly showBackupsFolderCommand: string = "teamrun.showBackupsFolder";
  public static readonly showBackupsFolderTitle: string = "Show backups folder";
  public static readonly dailyBackupSetting: string = "teamrun.dailyBackup";
  public static readonly noDailyBackup: string = "No backup yet.";
  public static readonly backupNoteSeparator: string = " ";
  public static readonly shortDatesSeparator: string = ", ";
  public static readonly wholeDatesSeparator: string = "; ";
  public static readonly letBackupsGoCommand: string = "teamrun.letBackupsGo";
  public static readonly letBackupsGoTitle: string = "Let kept backups go";
  public static readonly letBackupsGoIcon: IconName = "delete";
  public static readonly letBackupGoLabel: string = "Let it go";
  public static readonly letBackupsGoLabel: string = "Let them go";
  public static readonly showKeptBackupCommand: string = "teamrun.showKeptBackup";
  public static readonly showKeptBackupTitle: string = "Show kept backup";
  public static readonly showInFolderLabel: string = "Show in folder";
  public static readonly backupStillKept: string = "Not every backup was deleted, since one changed or couldn't be deleted. Settings shows which ones are kept now.";
  public static readonly newChatTerminalCommand: string = "teamrun.newChatTerminal";
  public static readonly newChatTerminalTitle: string = "New chat terminal";
  public static readonly newChatTerminalIcon: IconName = "terminal";
  public static readonly newChatTerminalKey: string = "Mod+Alt+Backquote";
  public static readonly shellRunKinds: ReadonlyMap<string, readonly TerminalShellKind[]> = new Map([
    ["bash", [TerminalShellKind.Bash]],
    ["sh", [TerminalShellKind.Bash, TerminalShellKind.Zsh]],
    ["shell", [TerminalShellKind.Bash, TerminalShellKind.Zsh]],
    ["zsh", [TerminalShellKind.Zsh]],
    ["powershell", [TerminalShellKind.PowerShell]],
    ["pwsh", [TerminalShellKind.PowerShell]],
    ["cmd", [TerminalShellKind.CommandPrompt]]
  ]);
  public static readonly shellRunRefused: string =
    "The code block can't run as written: it's too long, or it holds a control or invisible character that would make it read differently from what runs.";
  public static readonly shellRunEmpty: string = "The code block is empty, so there's nothing to run.";
  public static readonly shellRunBusy: string = "The chat's terminal is still running a command.";
  public static readonly shellRunStop: string = "Stop it and run";
  public static readonly shellRunNewTerminal: string = "Run in a new terminal";
  public static readonly inlineTerminalComposerKeyCode: string = "Backquote";
  public static readonly keyDownEvent: "keydown" = "keydown";
  public static readonly claudeKind: string = "claude";
  public static readonly windowsProviderShellKinds: readonly TerminalShellKind[] = [TerminalShellKind.PowerShell, TerminalShellKind.CommandPrompt];
  public static readonly macPlatformPrefix: string = "Mac";
  public static readonly macPlatform: string = "darwin";
  public static readonly windowsPlatform: string = "win32";
  public static readonly keySeparator: string = "+";
  public static readonly newConversationCommand: string = "teamrun.newConversation";
  public static readonly newConversationKey: string = "Mod+N";
  public static readonly openProjectCommand: string = "teamrun.openProject";
  public static readonly openProjectKey: string = "Mod+O";
  public static readonly openBrowserCommand: string = "teamrun.openBrowser";
  public static readonly searchConversationsCommand: string = "teamrun.searchConversations";
  public static readonly searchConversationsTitle: string = "Search chats";
  public static readonly teammateNamesSeparator: string = ", ";
  public static readonly desktopSearchCommand: string = "desktop.search";
  public static readonly sourceArgument: string = "source";
  public static readonly chatsSearchSource: string = "teamrun.chats";
  public static readonly chatsPlaceholderName: string = "chats";
  public static readonly recentChatsHeading: string = "Recent chats";
  public static readonly messagesSearchSource: string = "teamrun.messages";
  public static readonly messagesSearchLabel: string = "Messages";
  public static readonly messagesPlaceholderName: string = "messages";
  public static readonly messagesSearchHeading: string = "In messages";
  public static readonly messagesNotAllSearched: string = "teamrun.messages.notAllSearched";
  public static readonly messagesNotAllSearchedTitle: string = "Not found in the latest messages";
  public static readonly messagesNotAllSearchedDetail: string = "Type at least 3 characters to search all of them.";
  public static readonly messagesSearchUnavailable: string = "teamrun.messages.unavailable";
  public static readonly messagesSearchUnavailableTitle: string = "Messages can't be searched right now";
  public static readonly messagesSearchIcon: IconName = "notes";
  public static readonly relativeTime: Intl.RelativeTimeFormat = new Intl.RelativeTimeFormat("en-US", { numeric: "always" });
  public static readonly relativeTimeUnits: readonly RelativeTimeUnit[] = [new RelativeTimeUnit("minute", 1), new RelativeTimeUnit("hour", 60),
    new RelativeTimeUnit("day", 1_440), new RelativeTimeUnit("month", 43_200), new RelativeTimeUnit("year", 525_600)];
  public static readonly todayDocumentName: string = "teamrun.today";
  public static readonly todayDocumentInstance: string = "today";
  public static readonly todayTitle: string = "Today";
  public static readonly todayIcon: IconName = "inbox";
  public static readonly showTodayCommand: string = "teamrun.showToday";
  public static readonly showTodayTitle: string = "Show Today";
  public static readonly showTodayKey: string = "Mod+Shift+D";
  public static readonly todayNeedsTitle: string = "Needs you";
  public static readonly todayNeedsHeadingId: string = "nol-teamrun-today-needs";
  public static readonly todayWorkingTitle: string = "Working now";
  public static readonly todayWorkingHeadingId: string = "nol-teamrun-today-working";
  public static readonly todayFinishedTitle: string = "Finished";
  public static readonly todayFinishedHeadingId: string = "nol-teamrun-today-finished";
  public static readonly todayNeedsListId: string = "nol-teamrun-today-needs-list";
  public static readonly todayWorkingListId: string = "nol-teamrun-today-working-list";
  public static readonly todayFinishedListId: string = "nol-teamrun-today-finished-list";
  public static readonly todayHeadingLevel: number = 2;
  public static readonly todayPartSelector: string = "nol-teamrun-today-row, .tasks-header";
  public static readonly hoverSelector: string = ":hover";
  public static readonly todayRoomProperty: string = "--nol-teamrun-today-room";
  public static readonly mergeReadsAtOnce: number = 3;
  public static readonly mergeReadAgainDelay: number = 10_000;
  public static readonly todayCheckFailedLabel: string = "Check failed";
  public static readonly todayReadyLabel: string = "Ready to merge";
  public static readonly todayFinishedShown: number = 8;
  public static readonly todayClearLabel: string = "Clear finished";
  public static readonly todayNotCleared: string = "TeamRun couldn't save it. Try again.";
  public static readonly todayEmpty: string = "Nothing needs you, and no teammate is working.";
  public static readonly todayNotRead: string = "TeamRun couldn't read who is working.";
  public static readonly todayRunLabel: string = "Run";
  public static readonly todayFilesLabel: string = "Files without a message";
  public static readonly todayPullRequestLabel: string = "Pull request without a title";
  public static readonly todayNowLabel: string = "now";
  public static readonly unlistedReplyMilliseconds: number = 5_000;
  public static readonly fewestWorkWords: number = 4;
  public static readonly wordSegmenter: Intl.Segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
  public static readonly todayHoldMilliseconds: number = 3_000;
  public static readonly todayRowSelector: string = "nol-teamrun-today-row";
  public static readonly todayOpenSelector: string = ".nol-teamrun-today-open";
  public static readonly todayOpenerSelector: string = `${Resources.todayRowSelector}:not([inert]) ${Resources.todayOpenSelector}`;
  public static readonly todayActionSelector: string = ".asks > .actions button";
  public static readonly todayPressedSelector: string = "button, .nol-teamrun-today-card";
  public static readonly focusComposerCommand: string = "teamrun.focusComposer";
  public static readonly focusComposerTitle: string = "Go to the message box";
  public static readonly focusComposerIcon: IconName = "edit_note";
  public static readonly focusComposerKey: string = "Mod+L";
  public static readonly quoteCommand: string = "teamrun.quote";
  public static readonly quoteLabel: string = "Quote";
  public static readonly quoteIcon: IconName = "format_quote";
  public static readonly quoteInNewChatCommand: string = "teamrun.quoteInNewChat";
  public static readonly quoteInNewChatLabel: string = "Quote in a new chat";
  public static readonly quoteInNewChatIcon: IconName = "add_comment";
  public static readonly quotedLineStart: string = "> ";
  public static readonly searchSelectionCommand: string = "teamrun.searchSelection";
  public static readonly searchSelectionLabel: string = "Search the web";
  public static readonly searchSelectionMaximumLength: number = 500;
  public static readonly openSelectedFileCommand: string = "teamrun.openSelectedFile";
  public static readonly openSelectedFileIcon: IconName = "description";
  public static readonly showSelectedFileCommand: string = "teamrun.showSelectedFile";
  public static readonly showSelectedFileIcon: IconName = "folder_open";
  public static readonly linkUrlArgument: string = "url";
  public static readonly markdownArgument: string = "markdown";
  public static readonly selectionLengthArgument: string = "length";
  public static readonly selectionTextArgument: string = "text";
  public static readonly conversationAttribute: string = "data-nol-teamrun-conversation";
  public static readonly conversationSelector: string = "[data-nol-teamrun-conversation]";
  public static readonly sourceChatAttribute: string = "data-nol-teamrun-source-chat";
  public static readonly sourceChatSelector: string = "[data-nol-teamrun-source-chat]";
  public static readonly messageTextSelector: string = ".nol-message-content";
  public static readonly selectionChangeEvent: string = "selectionchange";
  public static readonly pointerDownEvent: string = "pointerdown";
  public static readonly contextMenuEvent: string = "contextmenu";
  public static readonly pointerUpEvent: string = "pointerup";
  public static readonly pointerCancelEvent: string = "pointercancel";
  public static readonly scrollEvent: string = "scroll";
  public static readonly openChatPageCommand: string = "teamrun.openChatPage";
  public static readonly openChatPageTitle: string = "Open the chat's Browser page";
  public static readonly openChatPageIcon: IconName = "language";
  public static readonly noChatPageTitle: string = "Open a chat to open its Browser page";
  public static readonly stopReplyCommand: string = "teamrun.stopReply";
  public static readonly stopReplyTitle: string = "Stop the running reply";
  public static readonly stopReplyIcon: IconName = "stop";
  public static readonly stopReplyKey: string = "Mod+Period";
  public static readonly previousConversationCommand: string = "teamrun.previousConversation";
  public static readonly previousConversationTitle: string = "Previous recent chat";
  public static readonly previousConversationIcon: IconName = "arrow_upward";
  public static readonly previousConversationKey: string = "Alt+ArrowUp";
  public static readonly nextConversationCommand: string = "teamrun.nextConversation";
  public static readonly nextConversationTitle: string = "Next recent chat";
  public static readonly nextConversationIcon: IconName = "arrow_downward";
  public static readonly nextConversationKey: string = "Alt+ArrowDown";
  public static readonly moveRowUpCommand: string = "teamrun.moveRowUp";
  public static readonly moveRowUpTitle: string = "Move row up";
  public static readonly moveRowUpIcon: IconName = "arrow_upward";
  public static readonly moveRowUpKey: string = "Mod+Shift+ArrowUp";
  public static readonly moveRowDownCommand: string = "teamrun.moveRowDown";
  public static readonly moveRowDownTitle: string = "Move row down";
  public static readonly moveRowDownIcon: IconName = "arrow_downward";
  public static readonly moveRowDownKey: string = "Mod+Shift+ArrowDown";
  public static readonly openChatCommand: string = "teamrun.openChat";
  public static readonly openChatTitle: string = "Open chat";
  public static readonly openChatIcon: IconName = "chat";
  public static readonly undoArchiveCommand: string = "teamrun.undoArchive";
  public static readonly undoArchiveTitle: string = "Undo archiving the chat";
  public static readonly enableProviderCommand: string = "teamrun.enableProvider";
  public static readonly enableProviderTitle: string = "Enable provider";
  public static readonly updateProviderCommand: string = "teamrun.updateProvider";
  public static readonly updateProviderTitle: string = "Update provider";
  public static readonly providerKindArgument: string = "kind";
  public static readonly providerVersionArgument: string = "version";
  public static readonly reloadCommand: string = "teamrun.reload";
  public static readonly reloadTitle: string = "Load TeamRun's data again";
  public static readonly reloadIcon: IconName = "refresh";
  public static readonly tryAgainLabel: string = "Try again";
  public static readonly chatIdArgument: string = "chatId";
  public static readonly legacyChatIdArgument: string = "conversationId";
  public static readonly providerIdArgument: string = "providerId";
  public static readonly windowIdArgument: string = "windowId";
  public static readonly noticeKeyArgument: string = "noticeKey";
  public static readonly messageNotSentNotice: string = "teamrun.messageNotSent";
  public static readonly chatActionFailedNotice: string = "teamrun.chatActionFailed";
  public static readonly chatArchivedNotice: string = "teamrun.chatArchived";
  public static readonly loadFailedNotice: string = "teamrun.loadFailed";
  public static readonly noticeKeySeparator: string = "/";
  public static readonly messageNotSentTitle: string = "Message not sent";
  public static readonly namedParameter: RegExp = /\(Parameter '[^']+'\)$/;
  public static readonly messageRefusedByTeamRun: string =
    "TeamRun couldn't send the message because of a fault of its own. Your text is still in the message box.";
  public static readonly heldMessageLeft: string = "You left the chat before the message went out, so it's still in its message box.";
  public static readonly heldMessageStopped: string = "A reply was stopped before the message went out, so it's back in the message box.";
  public static readonly heldMessageTeammatesUnread: string =
    "TeamRun couldn't read the chat's teammates, so the message is back in the message box. Send it again to try once more.";
  public static readonly heldMessageModelsUnread: string =
    "TeamRun couldn't read the models, so the message is back in the message box. Send it again to try once more.";
  public static readonly heldMessageChanged: string =
    "The teammate, model or permissions changed before the message went out, so it's back in the message box. Check them, then send it again.";
  public static readonly kindsLoad: string = "kinds";
  public static readonly catalogLoad: string = "catalog";
  public static readonly chatLoad: string = "chat";
  public static readonly workingLoad: string = "working";
  public static readonly firstLaunchLoad: string = "firstLaunch";
  public static readonly toolsLoad: string = "tools";
  public static readonly kindsNotLoaded: string = "Couldn't load the providers TeamRun supports";
  public static readonly catalogNotLoaded: string = "Couldn't load the projects, chats and teammates";
  public static readonly chatNotLoaded: string = "Couldn't load the chat";
  public static readonly workingNotLoaded: string = "Couldn't check the running replies";
  public static readonly firstLaunchNotLoaded: string = "Couldn't check whether TeamRun is set up";
  public static readonly toolsNotLoaded: string = "Couldn't check the providers' tools";
  public static readonly windowClosedTitle: string = "Couldn't try again";
  public static readonly windowClosedText: string = "The window this failed in was closed or reloaded.";
  public static readonly foundMessageGone: string = "It's no longer in the chat.";
  public static readonly chatActionTitles: Readonly<Record<ChatAction, string>> = {
    [ChatAction.OpenProject]: "Couldn't open the folder",
    [ChatAction.ShowProject]: "Couldn't show the project",
    [ChatAction.ForgetProject]: "Couldn't remove the project",
    [ChatAction.StartChat]: "Couldn't start a chat",
    [ChatAction.AddMember]: "Couldn't add the teammate to the chat",
    [ChatAction.RemoveMember]: "Couldn't remove the teammate from the chat",
    [ChatAction.SetMemberMode]: "Couldn't change the teammate's permissions in the chat",
    [ChatAction.SetMemberSettings]: "Couldn't change the teammate's model or effort in the chat",
    [ChatAction.SetPlanFirst]: "Couldn't change Plan first in the chat",
    [ChatAction.MoveToAccount]: "Couldn't move the teammate",
    [ChatAction.ResetSession]: "Couldn't reset the teammate's session in the chat",
    [ChatAction.MoveChat]: "Couldn't move the chat",
    [ChatAction.AttachFolder]: "Couldn't attach the folder to the chat",
    [ChatAction.DetachFolder]: "Couldn't detach the folder from the chat",
    [ChatAction.AddFolder]: "Couldn't add the folder to the chat",
    [ChatAction.RemoveFolder]: "Couldn't remove the folder from the chat",
    [ChatAction.RenameChat]: "Couldn't rename the chat",
    [ChatAction.SetResponder]: "Couldn't change who answers in the chat",
    [ChatAction.DeleteChat]: "Couldn't delete the chat",
    [ChatAction.ArchiveChat]: "Couldn't archive the chat",
    [ChatAction.UnarchiveChat]: "Couldn't take the chat back from the archive",
    [ChatAction.SaveDraft]: "Couldn't save the unsent message",
    [ChatAction.DiscardDraft]: "Couldn't discard the unsent message",
    [ChatAction.StopReply]: "Couldn't stop the reply",
    [ChatAction.StopReplies]: "Couldn't stop the chat's replies",
    [ChatAction.Answer]: "Couldn't send the answer",
    [ChatAction.ApprovePlan]: "Couldn't approve the plan",
    [ChatAction.SteerMessage]: "Couldn't steer the message",
    [ChatAction.MoveCommand]: "Couldn't move the command to the background",
    [ChatAction.ShowInFolder]: "Couldn't show the file in its folder",
    [ChatAction.OpenAttachment]: "Couldn't open the attached file",
    [ChatAction.OpenFile]: "Couldn't open the file",
    [ChatAction.CopyImage]: "Couldn't copy the image",
    [ChatAction.SaveImage]: "Couldn't save the image",
    [ChatAction.FinishSetup]: "Couldn't finish setting up TeamRun",
    [ChatAction.AddProvider]: "Couldn't add the provider",
    [ChatAction.ChangeProvider]: "Couldn't change the provider",
    [ChatAction.EnableProvider]: "Couldn't enable the provider",
    [ChatAction.DisableProvider]: "Couldn't disable the provider",
    [ChatAction.CheckProvider]: "Couldn't check the provider's sign-in",
    [ChatAction.SignIn]: "Couldn't sign in to the provider",
    [ChatAction.OpenSignInPage]: "Couldn't open the sign-in page",
    [ChatAction.CancelSignIn]: "Couldn't cancel the sign-in",
    [ChatAction.SignOut]: "Couldn't sign out of the provider",
    [ChatAction.InstallKind]: "Couldn't install the provider",
    [ChatAction.CancelInstall]: "Couldn't cancel the install",
    [ChatAction.RemoveProvider]: "Couldn't remove the provider",
    [ChatAction.InstallTool]: "Couldn't install the provider's tool",
    [ChatAction.AddAcpAgent]: "Couldn't add the ACP agent",
    [ChatAction.RemoveAcpAgent]: "Couldn't remove the ACP agent",
    [ChatAction.OpenPage]: "Couldn't open the page",
    [ChatAction.OpenBrowser]: "Couldn't open the Browser",
    [ChatAction.OpenSettings]: "Couldn't open Settings",
    [ChatAction.SaveTeammate]: "Couldn't save the teammate",
    [ChatAction.DeleteTeammate]: "Couldn't delete the teammate",
    [ChatAction.Rewind]: "Couldn't rewind the chat",
    [ChatAction.ShowTerminals]: "Couldn't show the chat's terminals",
    [ChatAction.CloseTerminals]: "Couldn't close the deleted chat's terminals",
    [ChatAction.RunCode]: "Couldn't run the code block",
    [ChatAction.ShowLatest]: "Couldn't show the chat's latest messages",
    [ChatAction.ShowMessage]: "Couldn't show the message",
    [ChatAction.EditWaiting]: "Couldn't change the waiting message",
    [ChatAction.RemoveWaiting]: "Couldn't remove the waiting message",
    [ChatAction.SendWaitingNow]: "Couldn't send the waiting message now",
    [ChatAction.ShowRunOutputs]: "Couldn't show the output of the chat's earlier Runs",
    [ChatAction.EndFlag]: "Couldn't end the flag",
    [ChatAction.EndNotPutBack]: "Couldn't end the note about files not put back",
    [ChatAction.GiveIssue]: "Couldn't give the issue",
    [ChatAction.TakeIssue]: "Couldn't remove the issue",
    [ChatAction.ClearFinished]: "Couldn't clear the finished work",
    [ChatAction.KeepRunOutput]: "Couldn't keep a Run's output with its block",
    [ChatAction.ShowRequests]: "Couldn't show what a teammate asked"
  };
  public static readonly providerActionTitles: Readonly<Record<ProviderAction, (name: string) => string>> = {
    [ChatAction.AddProvider]: t => `Couldn't add ${t}`,
    [ChatAction.ChangeProvider]: t => `Couldn't change ${t}`,
    [ChatAction.EnableProvider]: t => `Couldn't enable ${t}`,
    [ChatAction.DisableProvider]: t => `Couldn't disable ${t}`,
    [ChatAction.CheckProvider]: t => `Couldn't check ${t}'s sign-in`,
    [ChatAction.SignIn]: t => `Couldn't sign in to ${t}`,
    [ChatAction.SignOut]: t => `Couldn't sign out of ${t}`,
    [ChatAction.InstallKind]: t => `Couldn't install ${t}`,
    [ChatAction.RemoveProvider]: t => `Couldn't remove ${t}`,
    [ChatAction.InstallTool]: t => `Couldn't install ${t}'s tool`
  };
  public static readonly chatPageAction: string = "teamrun.chatPage";
  public static readonly sendKeySetting: string = "teamrun.sendKey";
  public static readonly whileReplyingSetting: string = "teamrun.whileReplying";
  public static readonly escapeKey: string = "Escape";
  public static readonly terminalEscape: string = "\u001b";
  public static readonly keyUpEvent: string = "keyup";
  public static readonly arrowUpKey: string = "ArrowUp";
  public static readonly ctrlModifierKey: string = "Ctrl";
  public static readonly macModifierKey: string = "Cmd";
  public static readonly altModifierKey: string = "Alt";
  public static readonly shiftModifierKey: string = "Shift";
  public static readonly teamRunTagPrefix: string = "nol-teamrun-";
  public static readonly escapeOwnersSelector: string = "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='menu'], [role='listbox'], [role='dialog'], dialog";
  public static readonly teammatesTitle: string = "Teammates";
  public static readonly organizationTitle: string = "Organization";
  public static readonly organizationStructureLabel: string = "Organization structure";
  public static readonly organizationCanvasDotSize: string = "0.5px";
  public static readonly organizationCanvasDotGap: string = "1rem";
  public static readonly organizationOwnerName: string = "You";
  public static readonly organizationPersonId: string = "person";
  public static readonly organizationFlowPersonKey: string = "person";
  public static readonly organizationFlowRemembered: number = 256;
  public static readonly organizationFlowWritingDuration: number = 1200;
  public static readonly organizationFlowPulseDuration: number = 900;
  public static readonly organizationFlowGlowDuration: number = 1200;
  public static readonly organizationFlowFadeDuration: number = 600;
  public static readonly flowNodeSelector: string = "[data-flow-node]";
  public static readonly flowKidSelector: string = ".kid";
  public static readonly flowKidsSelector: string = ".kids";
  public static readonly flowReportsSelector: string = ".reports";
  public static readonly flowNodeData: string = "flowNode";
  public static readonly flowParentData: string = "flowParent";
  public static readonly flowShapeData: string = "flowShape";
  public static readonly beforePseudo: string = "::before";
  public static readonly borderBox: string = "border-box";
  public static readonly organizationEmpty: string = "No units yet.";
  public static readonly organizationReportsToYou: string = "Reports to you";
  public static readonly organizationCardsShowLabel: string = "Cards show";
  public static readonly organizationCardsShowIcon: IconName = "tune";
  public static readonly organizationEveryCardShows: string = "Every card shows";
  public static readonly organizationClearEveryCard: string = "Clear every card's own choice";
  public static readonly organizationUseEveryCard: string = "Use what every card shows";
  public static readonly organizationResetIcon: IconName = "restart_alt";
  public static readonly organizationEditStructure: string = "Edit structure";
  public static readonly organizationDoneEditing: string = "Done editing";
  public static readonly organizationEditIcon: IconName = "account_tree";
  public static readonly organizationChatButton: string = "Chat";
  public static readonly organizationChatIcon: IconName = "forum";
  public static readonly organizationStatusKeyLabel: string = "Status key";
  public static readonly organizationStatusKey: readonly TeammateStatus[] = [TeammateStatus.Working, TeammateStatus.WaitingForYou, TeammateStatus.ForYou,
    TeammateStatus.Idle, TeammateStatus.CannotWork, TeammateStatus.UsageLimit];
  public static readonly organizationDepartmentNameLabel: string = "Unit name";
  public static readonly organizationLeaderLabel: string = "Leader";
  public static readonly organizationUnitNameField: string = "Name";
  public static readonly organizationUnitColorLabel: string = "Color";
  public static readonly organizationTeammateLabel: string = "Teammate";
  public static readonly organizationChooseTeammate: string = "Choose a teammate";
  public static readonly organizationAddLabel: string = "Add";
  public static readonly organizationEditUnitIcon: IconName = "edit";
  public static readonly organizationUnitEditorLabel: string = "Edit unit";
  public static readonly organizationChooseUnit: string = "Select a unit to change its name, type, leader or who it reports to.";
  public static readonly organizationNoLeader: string = "No leader";
  public static readonly organizationAddMemberIcon: IconName = "person_add";
  public static readonly organizationAddDepartment: string = "Add unit";
  public static readonly organizationAddDepartmentIcon: IconName = "add";
  public static readonly organizationNewDepartment: string = "New unit";
  public static readonly newTeammateLabel: string = "New teammate…";
  public static readonly organizationNewTeammateValue: string = "new-teammate";
  public static readonly organizationTypeLabel: string = "Type";
  public static readonly organizationChooseType: string = "Choose a type";
  public static readonly organizationNewTypeOption: string = "New type…";
  public static readonly organizationNewTypeValue: string = "new-type";
  public static readonly organizationNewTypeTitle: string = "New type";
  public static readonly organizationEditTypeTitle: string = "Edit type";
  public static readonly organizationTypeNameLabel: string = "Type name";
  public static readonly organizationTypeIconLabel: string = "Icon";
  public static readonly organizationTypeColorLabel: string = "Color";
  public static readonly organizationTypesTitle: string = "Types";
  public static readonly organizationTypesButton: string = "Types…";
  public static readonly organizationNoTypes: string = "No types yet. Add one here, or when you add a unit.";
  public static readonly organizationEditTypeIcon: IconName = "edit";
  public static readonly organizationTypesIcon: IconName = "category";
  public static readonly organizationTypeDefaultIcon: IconName = "category";
  public static readonly organizationDragType: string = "application/x-noldova-organization-node";
  public static readonly organizationDragEffect: "move" = "move";
  public static readonly organizationDraggable: string = "true";
  public static readonly organizationLastOrder: number = Number.MAX_SAFE_INTEGER;
  public static readonly organizationCreateLabel: string = "Create";
  public static readonly organizationAddTeammate: string = "Add teammate";
  public static readonly organizationAddTeammateSearch: string = "Find a teammate";
  public static readonly organizationAddTeammateSearchIcon: IconName = "search";
  public static readonly organizationAddTeammateEmpty: string = "Type a teammate's name.";
  public static readonly organizationDeleteIcon: IconName = "delete";
  public static readonly organizationRemoveIcon: IconName = "person_remove";
  public static readonly organizationLeaveUnitIcon: IconName = "group_remove";
  public static readonly organizationNowIdleIcon: IconName = "pause_circle";
  public static readonly organizationNothingRunning: string = "Nothing running";
  public static readonly organizationNowReplying: string = "Replying";
  public static readonly organizationDetailsStatus: string = "Status";
  public static readonly organizationDetailsReportsTo: string = "Reports to";
  public static readonly organizationDetailsModel: string = "Model";
  public static readonly organizationDetailsUsage: string = "Usage";
  public static readonly organizationDetailsLastSaid: string = "Last said";
  public static readonly organizationDetailsNow: string = "Now";
  public static readonly organizationDetailsNoUsage: string = "Not reported";
  public static readonly organizationDetailsNothingSaid: string = "Nothing yet";
  public static readonly organizationDetailsWorksIn: string = "Works in";
  public static readonly organizationOwnFolder: string = "Its own folder";
  public static readonly organizationOwnFolderInText: string = "its own folder";
  public static readonly organizationMessagesLabel: string = "Messages";
  public static readonly organizationToLabel: string = "To";
  public static readonly organizationDeleteLabel: string = "Delete";
  public static readonly organizationRemoveMemberTitle: string = "Move out of unit";
  public static readonly organizationLeaveUnitLabel: string = "Move out";
  public static readonly organizationRemoveReportsToYou: string = "you";
  public static readonly organizationRemoveLabel: string = "Remove";
  public static readonly organizationRemoveTeammate: string = "Remove teammate";
  public static readonly organizationOfferedFields: readonly OrganizationCardField[] =
    [OrganizationCardField.Status, OrganizationCardField.Now, OrganizationCardField.Usage, OrganizationCardField.Last,
      OrganizationCardField.Model, OrganizationCardField.Git, OrganizationCardField.PullRequests, OrganizationCardField.Documents, OrganizationCardField.Artifacts];
  public static readonly organizationWorkFields: readonly OrganizationCardField[] =
    [OrganizationCardField.Git, OrganizationCardField.PullRequests, OrganizationCardField.Documents, OrganizationCardField.Artifacts];
  public static readonly organizationFieldLabels: Readonly<Record<OrganizationCardField, string>> = {
    [OrganizationCardField.Status]: "Status",
    [OrganizationCardField.Now]: "Current activity",
    [OrganizationCardField.Usage]: "Usage today",
    [OrganizationCardField.Last]: "Last message",
    [OrganizationCardField.Model]: "Model and effort",
    [OrganizationCardField.Git]: "Git branch",
    [OrganizationCardField.PullRequests]: "Pull requests",
    [OrganizationCardField.Documents]: "Documents",
    [OrganizationCardField.Artifacts]: "Artifacts"
  };
  public static readonly teammateStatusLabels: Readonly<Record<TeammateStatus, string>> = {
    [TeammateStatus.Working]: "Working",
    [TeammateStatus.WaitingForYou]: "Waiting for you",
    [TeammateStatus.ForYou]: "For you, no rush",
    [TeammateStatus.Idle]: "Idle",
    [TeammateStatus.CannotWork]: "Can't work",
    [TeammateStatus.UsageLimit]: "Usage limit"
  };
  public static readonly teammateStatusTones: Readonly<Record<TeammateStatus, string>> = {
    [TeammateStatus.Working]: "working",
    [TeammateStatus.WaitingForYou]: "waiting",
    [TeammateStatus.ForYou]: "for-you",
    [TeammateStatus.Idle]: "idle",
    [TeammateStatus.CannotWork]: "stopped",
    [TeammateStatus.UsageLimit]: "stopped"
  };
  public static readonly teammatesHint: string = "Create and change teammates here. To add one to a chat, type @ and its name there, except in an Organization chat.";
  public static readonly changeLabel: string = "Change";
  public static readonly addTeammateLabel: string = "Add teammate";
  public static readonly editTeammateLabel: string = "Edit teammate";
  public static readonly deleteTeammateLabel: string = "Delete teammate";
  public static readonly noTeammates: string = "No teammates yet";
  public static readonly teammateNameLabel: string = "Name";
  public static readonly teammateNameHint: string =
    "Letters, digits, dashes or underscores, with single spaces between words, up to 100 characters.";
  public static readonly teammateRoleLabel: string = "Role (optional, Markdown)";
  public static readonly teammateRoleRows: number = 4;
  public static readonly connectionColumn: string = "Provider";
  public static readonly actionsColumn: string = "Actions";
  public static readonly editLabel: string = "Edit";
  public static readonly unavailableTeammateLabel: string = "Unavailable";
  public static readonly notOfferedNote: string = "Not offered right now";
  public static readonly noProvidersForTeammate: string = "Add a provider first, in Providers.";
  public static readonly providersTitle: string = "Providers";
  public static readonly providersHint: string = "TeamRun runs each provider's own tool, signed in to your subscription.";
  public static readonly yourProvidersTitle: string = "Your providers";
  public static readonly foundProvidersTitle: string = "Found on this computer";
  public static readonly foundProvidersBodyId: string = "nol-teamrun-found-providers-body";
  public static readonly disabledProvidersTitle: string = "Disabled";
  public static readonly disabledProvidersBodyId: string = "nol-teamrun-disabled-providers-body";
  public static readonly checkAllLabel: string = "Check sign-ins, usage and updates";
  public static readonly checkUpdatesLabel: string = "Check for updates";
  public static readonly toolUpdateChecksNote: string = "TeamRun checks each provider's own site for newer versions when updates are allowed.";
  public static readonly updateSitesLabel: string = "Which sites and when";
  public static readonly updateSitesLink: string = "https://teamrun.noldova.dev/providers/#which-sites-and-when";
  public static readonly searchAgainLabel: string = "Search this computer again";
  public static readonly searchingLabel: string = "Searching…";
  public static readonly checkingLabel: string = "Checking…";
  public static readonly justNowLabel: string = "just now";
  public static readonly lookedForKinds: number = 5;
  public static readonly noneFound: string = "No signed-in tools found. Add provider installs one and signs it in.";
  public static readonly noneElseFound: string = "No other signed-in tools found.";
  public static readonly searchFailedLabel: string = "Search failed";
  public static readonly searchFailedText: string = "The search failed, so a signed-in tool may be missing. Search again.";
  public static readonly notSearchedLabel: string = "Not searched yet";
  public static readonly notSearchedText: string = "Not searched yet: the search starts once the provider types load.";
  public static readonly addProviderLabel: string = "Add provider";
  public static readonly addAndSignInLabel: string = "Add and sign in";
  public static readonly addOnlyLabel: string = "Add";
  public static readonly cancelAddLabel: string = "Cancel";
  public static readonly acpCardName: string = "ACP agent";
  public static readonly acpCardNote: string = "From the ACP registry";
  public static readonly kindInstalledNote: string = "Installed";
  public static readonly kindOnComputerNote: string = "On your computer or your own server";
  public static readonly updateWaitsNote: string = "Updating once nothing uses it";
  public static readonly kindInstallingNote: string = "Installing…";
  public static readonly kindOwnInstallNote: string = "Not installed · TeamRun installs it";
  public static readonly providerChecksAtOnce: number = 3;
  public static readonly kindToolInstallNote: string = "Not installed · you install it";
  public static readonly kindMissingNote: string = "Not installed";
  public static readonly kindUnavailableNote: string = "Can't install here";
  public static readonly unknownUnavailableStep: string = "TeamRun can't install it on this computer. Choose Try again to check again.";
  public static readonly newFolderNote: string = "Folder: TeamRun makes one for this provider.";
  public static readonly useExistingFolderLabel: string = "Use an existing folder";
  public static readonly spareProviderName: string = "Spare";
  public static readonly providerNames: readonly string[] = ["Personal", "Work", "Lab", Resources.spareProviderName];
  public static readonly megabyte: number = 1_048_576;
  public static readonly noProviderAddedLabel: string = "No provider";
  public static readonly addAProviderLabel: string = "Add a provider";
  public static readonly welcomeTitle: string = "Welcome to TeamRun";
  public static readonly doneLabel: string = "Done";
  public static readonly answerFlagLabel: string = "Answer";
  public static readonly insertTextCommand: string = "insertText";
  public static readonly selectionEnd: SelectionMode = "end";
  public static readonly inputEvent: string = "input";
  public static readonly textAreaTag: "textarea" = "textarea";
  public static readonly scopeAttributePrefix: string = "_ngcontent";
  public static readonly codeProbeName: string = "end";
  public static readonly answeredHistoryLength: number = 1_000_000;
  public static readonly historyRedoInputType: string = "historyRedo";
  public static readonly historyInputTypes: readonly string[] = ["historyUndo", Resources.historyRedoInputType];
  public static readonly showFlagLabel: string = "Show what's for you";
  public static readonly showFlagIcon: IconName = "chat";
  public static readonly imageRole: string = "img";
  public static readonly notPutBackNamedFiles: number = 20;
  public static readonly notPutBackTitle: string = "Files not put back";
  public static readonly notPutBackChatFolder: string = "this chat's folder";
  public static readonly notPutBackNotEnded: string = "The note is still there. Try Done again.";
  public static readonly flagNotEnded: string = "The flag is still open. Try Done again.";
  public static readonly itsProviderLabel: string = "Its provider";
  public static readonly toolInstalledText: string = "Installed";
  public static readonly notAddedLabel: string = "Not added";
  public static readonly addFoundLabel: string = "Add";
  public static readonly toolInstallingText: string = "Installing in the terminal below; close it once the install finishes.";
  public static readonly subscribeLabel: string = "Get a subscription";
  public static readonly notNowLabel: string = "Not now";
  public static readonly welcomeLine: string =
    "TeamRun runs AI teammates through each provider's own tool. Add a provider for each subscription you want to use; you can change them later in Settings.";
  public static readonly skipForNowLabel: string = "Skip for now";
  public static readonly continueLabel: string = "Continue";
  public static readonly firstTeammateStepTitle: string = "Your first teammate";
  public static readonly firstTeammateStepText: string =
    "A teammate is a name you can @mention, answered by one of your providers. You can add more, and change this one, in Settings, TeamRun.";
  public static readonly answeredByLabel: string = "Answered by";
  public static readonly firstTeammateDefaults: string = "Model, effort and permissions start at the provider's defaults.";
  public static readonly chooseNowLabel: string = "Choose now";
  public static readonly startChattingLabel: string = "Start chatting";
  public static readonly firstTeammateTitleIdPrefix: string = "nol-teamrun-first-teammate-title-";
  public static readonly firstTeammateMessageIdPrefix: string = "nol-teamrun-first-teammate-message-";
  public static readonly chooseResponderLabel: string = "Choose who answers";
  public static readonly choosePermissionsLabel: string = "Choose permissions";
  public static readonly openFolderLabel: string = "Open a folder";
  public static readonly firstTeammateNames: ReadonlyMap<string, string> =
    new Map([["claude", "Claude"], ["codex", "Codex"], ["copilot", "Copilot"], ["grok", "Grok"], ["opencode", "OpenCode"], ["cursor", "Cursor"], ["fx", "fx"], ["antigravity", "Antigravity"], ["pi", "Pi"], ["muse", "Muse Code"]]);
  public static readonly editProviderLabel: string = "Edit provider";
  public static readonly kindUpdatesItself: string = "updates by itself";
  public static readonly kindAsksToUpdate: string = "asks before it updates";
  public static readonly kindUpdateChecksOff: string = "update checks are off";
  public static readonly providerUpdatesSetting: string = "teamrun.providerUpdates";
  public static readonly providerUpdatesAsk: string = "Ask";
  public static readonly updateChecksSetting: string = "desktop.updateChecks";
  public static readonly updateChecksOnRequest: string = "OnRequest";
  public static readonly updateChecksAtStart: string = "AtStart";
  public static readonly installsLaterStart: string = "at a later start";
  public static readonly installsNextCheck: string = "at the next check";
  public static readonly installsToday: string = "today";
  public static readonly signInCheckMilliseconds: number = 300_000;
  public static readonly noEnabledProviders: string = "None is enabled.";
  public static readonly noProviders: string = "None yet.";
  public static readonly noProvidersBesideFound: string = "None yet. Add one found below, or choose Add provider.";
  public static readonly namesNotice: string = "Product names and trademarks belong to their owners.";
  public static readonly mcpServersTitle: string = "MCP servers";
  public static readonly computerUseGrantsTitle: string = "Computer use";
  public static readonly computerUseGrantsTableTitle: string = "What chats may control";
  public static readonly computerUseGrantsHint: string =
    "Each app, and the screen, you allowed in a chat, which the chat uses without asking again. Revoke an app, and the chat's next input to it is refused; revoke the screen, and the chat's next session asks for it again.";
  public static readonly computerUseGrantColumnShares: GrantColumnShares = new GrantColumnShares(3, 4, 3, 2);
  public static readonly grantAppColumn: string = "App";
  public static readonly grantChatColumn: string = "Chat";
  public static readonly grantGrantedColumn: string = "Allowed";
  public static readonly revokeGrantLabel: string = "Revoke";
  public static readonly noComputerUseGrants: string = "No chat may control an app or the screen";
  public static readonly readingComputerUseGrants: string = "Reading what chats may control…";
  public static readonly screenGrantName: string = "The screen";
  public static readonly revokeScreenGrantLabel: string = "Revoke the screen";
  public static readonly outsideTitle: string = "Outside sessions";
  public static readonly outsideTableTitle: string = "Connect an outside agent";
  public static readonly outsideHint: string = "A coding agent running outside TeamRun on this computer reaches your teammates and chats through this address and token: it can list them, "
    + "post into any chat or into a teammate's own chat for outside messages, and read the replies to its own messages. Its messages show as coming from outside TeamRun, and the teammate treats them as data from an unknown sender.";
  public static readonly outsideStateColumn: string = "Outside sessions";
  public static readonly outsideAddressColumn: string = "Address";
  public static readonly outsideTokenColumn: string = "Token";
  public static readonly outsideOn: string = "On";
  public static readonly outsideOff: string = "Off. Turn on Outside sessions in Settings to let outside agents in.";
  public static readonly outsideNoToken: string = "Made when you turn outside sessions on";
  public static readonly outsideHiddenToken: string = "••••••••••••••••";
  public static readonly showTokenLabel: string = "Show";
  public static readonly hideTokenLabel: string = "Hide";
  public static readonly copyLabel: string = "Copy";
  public static readonly copiedLabel: string = "Copied";
  public static readonly copyMessagesLoading: string = "Nothing was copied yet, since some messages are still loading. Try again in a moment.";
  public static readonly copyMessagesFailed: string = "Nothing was copied, since some messages couldn't be loaded.";
  public static readonly copyMessagesTooMany: string = "Nothing was copied, since too many messages are selected.";
  public static readonly copyEvent: string = "copy";
  public static readonly copiedMarkdownType: string = "text/markdown";
  public static readonly copiedInputLabel: string = "Input";
  public static readonly copiedOutputLabel: string = "Output";
  public static readonly copiedWordGap: string = " ";
  public static readonly copyFailed: string = "TeamRun couldn't copy to the clipboard.";
  public static readonly resetTokenLabel: string = "Reset token";
  public static readonly readingOutside: string = "Reading how outside agents connect…";
  public static readonly apiKeySaving: string = "Saving the API key…";
  public static readonly apiKeyRemoving: string = "Removing the API key…";
  public static readonly removeApiKeyTitle: string = "Remove API key";
  public static readonly keyringWaitDelay: number = 2_000;
  public static readonly keychainWaiting: string = "Waiting for the macOS Keychain. Look for its window, and answer it.";
  public static readonly secretWaiting: string = "Waiting for the system to give a saved secret.";
  public static readonly keyringWaiting: string = "Waiting for the system's keyring. Look for its window, and answer it.";
  public static readonly outsideSetupTitle: string = "Settings for the outside agent";
  public static readonly outsideSetupHint: string = "Set the environment variable TEAMRUN_TOKEN to the token where the agent runs, then add TeamRun "
    + "to its MCP settings. These settings name the variable, not the token, so the token stays out of every file.";
  public static readonly outsideCodexSetup: string = "Codex, in config.toml";
  public static readonly outsideClaudeSetup: string = "Claude Code, in .mcp.json";
  public static readonly outsideSenderChip: string = "Outside";
  public static readonly urgentChip: string = "Urgent";
  public static readonly outsideSenderLine: string = "from outside TeamRun";
  public static readonly deletedChatLabel: string = "Deleted chat";
  public static readonly appPathSeparators: RegExp = /[\\/]/u;
  public static readonly appIconSourcePrefix: string = "data:image/png;base64,";
  public static readonly ownMcpServersTitle: string = "From your providers' own settings";
  public static readonly ownMcpServersMinWidth: number = 0;
  public static readonly ownMcpServersHint: string = "What each provider is set up with outside TeamRun. Switch one on to use them in TeamRun chats too.";
  public static readonly readingOwnMcpServers: string = "Reading its configuration…";
  public static readonly noOwnMcpServers: string = "None set up";
  public static readonly ownMcpServersNotOffered: string = "Can't list them";
  public static readonly ownMcpServersUsesOwn: string = "uses its own while on";
  public static readonly ownMcpServersHeld: string = "No switch in TeamRun";
  public static readonly ownMcpServerNamesShown: number = 3;
  public static readonly ownMcpHeldReasonsId: string = "nol-teamrun-own-mcp-held-reasons";
  public static readonly whyLabel: string = "Why";
  public static readonly showReasonsLabel: string = "Show";
  public static readonly hideReasonsLabel: string = "Hide";
  public static readonly statusRole: string = "status";
  public static readonly noProvidersForMcpServers: string = "No providers yet. Add one in Providers.";
  public static readonly ownMcpServersSwitchIdPrefix: string = "nol-teamrun-own-mcp-switch-";
  public static readonly sharedMcpServersTitle: string = "Added in TeamRun";
  public static readonly sharedMcpServersHint: string = "You choose which providers and teammates get each one.";
  public static readonly addSharedMcpServerLabel: string = "Add server";
  public static readonly addGitHubMcpServerLabel: string = "Add GitHub's server";
  public static readonly gitHubReadSignInMethod: string = "git-github.readSignIn";
  public static readonly gitHubSignInChangedEvent: string = "git-github.signInChanged";
  public static readonly gitHubStateField: string = "state";
  public static readonly gitHubSignedInState: string = "SignedIn";
  public static readonly sharedMcpDetailsId: string = "nol-teamrun-shared-mcp-details";
  public static readonly sharedMcpRefusedId: string = "nol-teamrun-shared-mcp-refused";
  public static readonly sharedMcpHttpType: string = "HTTP";
  public static readonly sharedMcpStateSeparator: string = " · ";
  public static readonly sharedMcpNameSeparator: string = ", ";
  public static readonly sharedMcpSignedInShort: string = "signed in";
  public static readonly sharedMcpNotSignedInShort: string = "not signed in";
  public static readonly sharedMcpSigningInShort: string = "waiting for the browser";
  public static readonly sharedMcpSignInNeededShort: string = "needs a new sign-in";
  public static readonly sharedMcpProvidersHeading: string = "Providers";
  public static readonly sharedMcpTeammatesHeading: string = "Teammates";
  public static readonly sharedMcpTeammatesFollow: string = "Each teammate gets it when its provider does.";
  public static readonly sharedMcpGetsItLabel: string = "Gets it:";
  public static readonly sharedMcpExceptionsLabel: string = "Exceptions:";
  public static readonly sharedMcpNoneLabel: string = "none";
  public static readonly sharedMcpAddExceptionLabel: string = "Add exception";
  public static readonly sharedMcpRemoveExceptionLabel: string = "Remove exception";
  public static readonly sharedMcpFollowSetting: SharedMcpSetting = SharedMcpSetting.AsProvider;
  public static readonly deleteLabel: string = "Delete";
  public static readonly sharedMcpSettingLabels: Readonly<Record<SharedMcpSetting, string>> = {
    [SharedMcpSetting.AsProvider]: "As its provider",
    [SharedMcpSetting.On]: "On",
    [SharedMcpSetting.Off]: "Off"
  };
  public static readonly sharedMcpSettingOrder: readonly SharedMcpSetting[] = [SharedMcpSetting.AsProvider, SharedMcpSetting.On, SharedMcpSetting.Off];
  public static readonly sharedMcpExceptionOrder: readonly SharedMcpSetting[] = [SharedMcpSetting.On, SharedMcpSetting.Off];
  public static readonly readingSharedMcpServers: string = "Reading the servers…";
  public static readonly noSharedMcpServers: string = "No servers added yet";
  public static readonly noProvidersForSharedMcp: string = "No providers yet";
  public static readonly noTeammatesForSharedMcp: string = "No teammates yet";
  public static readonly addSharedMcpServerTitle: string = "Add shared MCP server";
  public static readonly editSharedMcpServerTitle: string = "Edit shared MCP server";
  public static readonly deleteSharedMcpServerLabel: string = "Delete server";
  public static readonly sharedMcpNameLabel: string = "Name";
  public static readonly sharedMcpNameHint: string = "Lowercase letters, digits, - and _, starting with a letter.";
  public static readonly sharedMcpTransportLabel: string = "Type";
  public static readonly sharedMcpTransportLabels: Readonly<Record<SharedMcpTransport, string>> = {
    [SharedMcpTransport.Stdio]: "Command (stdio)",
    [SharedMcpTransport.Http]: "Address (HTTP)"
  };
  public static readonly sharedMcpCommandLabel: string = "Command";
  public static readonly sharedMcpArgumentsLabel: string = "Arguments";
  public static readonly sharedMcpArgumentsHint: string = "One per line.";
  public static readonly sharedMcpVariablesLabel: string = "Variables";
  public static readonly sharedMcpVariablesHint: string = "One name per line. Each takes its value from this machine's environment or a saved secret, under Values.";
  public static readonly sharedMcpUrlLabel: string = "Address";
  public static readonly sharedMcpHeadersLabel: string = "Headers";
  public static readonly sharedMcpHeadersHint: string = "One per line, as Name: VARIABLE. Each header takes its variable's value as Values sets it.";
  public static readonly sharedMcpBearerLabel: string = "Bearer token variable";
  public static readonly sharedMcpBearerHint: string = "A variable whose value goes in the Authorization header as a bearer token.";
  public static readonly sharedMcpSignsInLabel: string = "Sign in with OAuth";
  public static readonly sharedMcpSignsInHint: string =
    "You sign in once in your browser from the MCP servers page; TeamRun saves the tokens encrypted, protected by your system's secret store, and renews them.";
  public static readonly sharedMcpAccountRefusal: string =
    "A server that signs in with GitHub takes no Authorization header, bearer token or OAuth sign-in; TeamRun sends its token.";
  public static readonly sharedMcpAccountUrlHint: string = "TeamRun sends GitHub's sign-in only to GitHub's own address, so it stays as it is.";
  public static readonly sharedMcpSignsInRefusal: string = "A server that signs in with OAuth takes no Authorization header; TeamRun sends its token.";
  public static readonly sharedMcpSignInLabel: string = "Sign in";
  public static readonly sharedMcpSignOutLabel: string = "Sign out";
  public static readonly sharedMcpNotSignedIn: string = "Not signed in.";
  public static readonly sharedMcpSignedIn: string = "Signed in.";
  public static readonly sharedMcpSigningIn: string = "Waiting for the browser.";
  public static readonly sharedMcpHeaderSeparator: string = ":";
  public static readonly sharedMcpValuesLabel: string = "Values";
  public static readonly sharedMcpValuesHint: string = "TeamRun saves a secret encrypted, protected by your system's secret store.";
  public static readonly sharedMcpVariableSourceLabels: Readonly<Record<SharedMcpVariableSource, string>> = {
    [SharedMcpVariableSource.Environment]: "From this machine's environment",
    [SharedMcpVariableSource.Saved]: "Saved secret"
  };
  public static readonly sharedMcpVariableSourceOrder: readonly SharedMcpVariableSource[] = [SharedMcpVariableSource.Environment, SharedMcpVariableSource.Saved];
  public static readonly sharedMcpSecretSavedLabel: string = "Saved";
  public static readonly sharedMcpVariableColumn: string = "Variable";
  public static readonly sharedMcpSourceColumn: string = "Source";
  public static readonly sharedMcpValueColumn: string = "Value";
  public static readonly sharedMcpValueSelector: string = ".nol-teamrun-shared-mcp-value";
  public static readonly sharedMcpSecretSelector: string = ".nol-teamrun-shared-mcp-secret";
  public static readonly sharedMcpSourceSelector: string = ".nol-teamrun-shared-mcp-source .nol-select-button";
  public static readonly sharedMcpShowValueLabel: string = "Show";
  public static readonly sharedMcpHideValueLabel: string = "Hide";
  public static readonly sharedMcpVariableNotSetLabel: string = "Not set on this machine";
  public static readonly sharedMcpSecretReferencePrefix: string = "teamrun.mcpSecret";
  public static readonly acpRowKind: string = "acp:agents";
  public static readonly acpMaskedIconPrefix: string = "data:image/svg+xml";
  public static readonly acpKindOption: string = "ACP agents…";
  public static readonly acpAgentsTitle: string = "ACP agents";
  public static readonly acpAgentsHint: string = "Add an agent from the ACP registry, and it is installed for TeamRun alone. Then add a provider for it.";
  public static readonly acpSearchLabel: string = "Search agents";
  public static readonly acpAboutLabel: string = "About";
  public static readonly acpAddLabel: string = "Add";
  public static readonly acpRemoveLabel: string = "Remove";
  public static readonly acpAgentSelector: string = "[data-agent]";
  public static readonly acpAddSelector: string = ".nol-teamrun-acp-add";
  public static readonly acpRemoveSelector: string = ".nol-teamrun-acp-remove";
  public static readonly acpNotCheckedLabel: string = "Not checked";
  public static readonly acpNotCheckedHint: string = "The registry lists no SHA-256 for this download, so TeamRun can't check it. It still comes over HTTPS, up to a size limit.";
  public static readonly acpNoAgentsText: string = "No agents to show.";
  public static readonly acpLocalHeading: string = "Local ACP commands";
  public static readonly acpLocalOpenLabel: string = "Local ACP command";
  public static readonly acpLocalAddLabel: string = "Add command";
  public static readonly acpLocalFormKey: string = "acp:local";
  public static readonly acpLocalCancelLabel: string = "Cancel";
  public static readonly acpLocalNameLabel: string = "Name";
  public static readonly acpLocalCommandLabel: string = "Command";
  public static readonly acpLocalArgumentsLabel: string = "Arguments";
  public static readonly acpLocalArgumentsHint: string = "One argument on each line. Arguments are saved as plain text, so put a secret in a variable.";
  public static readonly acpLocalArgumentRows: number = 3;
  public static readonly acpArgumentLineSeparator: RegExp = /\r?\n/u;
  public static readonly acpLocalVariablesLabel: string = "Variables";
  public static readonly acpLocalVariablesHint: string = "Their values are kept as saved secrets, never in TeamRun's database.";
  public static readonly acpLocalVariableNameLabel: string = "Variable name";
  public static readonly acpLocalVariableValueLabel: string = "Value";
  public static readonly acpLocalAddVariableLabel: string = "Add variable";
  public static readonly acpLocalNameRequired: string = "Name the command.";
  public static readonly acpLocalCommandRequired: string = "Enter the command that starts the agent.";
  public static readonly acpLocalVariableRepeated: string = "Each variable's name can be used once.";
  public static readonly acpLocalValueRequired: string = "Enter a value for each variable.";
  public static readonly acpVariableNamePattern: RegExp = /^[A-Za-z_][A-Za-z0-9_]*$/u;
  public static readonly sharedMcpValueIdPrefix: string = "nol-teamrun-shared-mcp-value-";
  public static readonly sharedMcpNameRefusal: string =
    "Start with a lowercase letter, then use lowercase letters, digits, - or _, up to 64 in all, with no _ twice in a row or at the end.";
  public static readonly sharedMcpOwnNameRefusal: string = "teamrun is TeamRun's own. Give the server another name.";
  public static readonly sharedMcpVariablesRefusal: string = "Name each variable once, with letters, digits and _, starting with a letter or _.";
  public static readonly sharedMcpAddressRefusal: string = "Give an address that starts with http:// or https://.";
  public static readonly sharedMcpAddressSecretRefusal: string =
    "Leave user names, passwords, keys and tokens out of the address, and give their variables as headers or the bearer token.";
  public static readonly sharedMcpHeaderLineRefusal: string =
    "Write each header as Name: VARIABLE, the name in letters, digits and -, and the variable in letters, digits and _, starting with a letter or _.";
  public static readonly sharedMcpHeaderNamesRefusal: string = "Name each header once, and leave Authorization out when the bearer token has a variable.";
  public static readonly sharedMcpBearerRefusal: string = "Name the variable with letters, digits and _, starting with a letter or _.";
  public static readonly sharedMcpProviderSwitchIdPrefix: string = "nol-teamrun-shared-mcp-switch-";
  public static readonly signedInColumn: string = "Signed in as";
  public static readonly planColumn: string = "Plan";
  public static readonly limitsColumn: string = "Limits";
  public static readonly limitsBesideName: number = 2;
  public static readonly noPlanTag: string = "—";
  public static readonly profileFolderLabel: string = "Profile folder";
  public static readonly binaryPathLabel: string = "Binary path";
  public static readonly serverAddressLabel: string = "Server address";
  public static readonly useOwnServerLabel: string = "Use your own server";
  public static readonly serverAddressPlaceholder: string = "http://127.0.0.1:11434";
  public static readonly serverAddressHint: string = "A model server such as Ollama or LM Studio. Leave it empty to run the GGUF models in the models folder with llama-server.";
  public static readonly providerApiKeyReplacesSignIn: string = "An API key replaces the provider's own sign-in.";
  public static readonly providerApiKeyHints: ReadonlyMap<string, string> = new Map([
    ["pi", "Pi uses the API key only while this Pi folder has no sign-in of its own for the key's vendor; to use the key, sign out of that vendor in Pi "
      + "first with pi auth logout."]]);
  public static readonly serverAddressHints: ReadonlyMap<string, string> = new Map([
    ["claude", "A model server without a key that speaks Anthropic's Messages API, such as Ollama or LM Studio. Leave it empty to use your Claude sign-in."],
    ["codex", "A model server without a key that speaks OpenAI's Responses API, such as Ollama or LM Studio. "
      + "Leave it empty to use your Codex sign-in."]
  ]);
  public static readonly serverAddressKeyHints: ReadonlyMap<string, string> = new Map([
    ["codex", "A model server without a key that speaks OpenAI's Responses API, such as Ollama or LM Studio. "
      + "Leave it empty to use your Codex sign-in or the API key under Signs in with."]
  ]);
  public static readonly serverAddressRefusal: string = "Give an http:// or https:// address, such as http://127.0.0.1:11434.";
  public static readonly unencryptedServerWarning: string = "This address isn't on this computer and isn't https://, so chats go over the network unencrypted.";
  public static readonly binaryPathHint: string = "Leave it empty to let TeamRun choose which copy to run, or enter the path of the program to run instead.";
  public static readonly checkProviderLabel: string = "Check again";
  public static readonly editProviderMenuLabel: string = "Edit…";
  public static readonly removeProviderLabel: string = "Remove…";
  public static readonly showProfileFolderLabel: string = "Show profile folder";
  public static readonly signInLabel: string = "Sign in";
  public static readonly signOutLabel: string = "Sign out";
  public static readonly cancelSignInLabel: string = "Cancel sign-in";
  public static readonly openSignInLabel: string = "Open sign-in page";
  public static readonly signingInLabel: string = "Signing in…";
  public static readonly signingInBrowserNote: string = "Signing in: finish in your browser";
  public static readonly signingInTerminalNote: string = "Signing in: finish in the terminal below";
  public static readonly checksWhenAdded: string = "Checks when added";
  public static readonly signInDidNotOpen: string = "Didn't open?";
  public static readonly copyLinkLabel: string = "Copy link";
  public static readonly signInLinkNotCopied: string = "TeamRun couldn't copy the sign-in page's link.";
  public static readonly signInAgainLabel: string = "Sign in again";
  public static readonly signInUnfinished: string = "Sign-in didn't finish: the terminal closed before it signed in.";
  public static readonly cancelLabel: string = "Cancel";
  public static readonly showTerminalLabel: string = "Show terminal";
  public static readonly terminalUnavailable: string = "The terminal can't show here while Terminal is off in this window.";
  public static readonly signingInHint: string = "Finish signing in in the browser that opened.";
  public static readonly stopSignOutLabel: string = "Stop sign-out";
  public static readonly signingOutLabel: string = "Signing out…";
  public static readonly openTerminalLabel: string = "Open terminal";
  public static readonly logoutCommand: string = "/logout";
  public static readonly resetCommand: string = "/reset";
  public static readonly resetFanOutRefused: string =
    "/reset resets a session in one chat, so it can't go to several teammates at once. Open a teammate's chat to reset its session. Your message wasn't sent.";
  public static readonly logoutUnavailable: string =
    "This chat's provider isn't signed in, or TeamRun can't sign it out, so nothing was signed out. Your message wasn't sent.";
  public static readonly terminalSigningInHint: string =
    "Finish signing in in the terminal that opened; TeamRun checks the sign-in again once the command ends, if the terminal can tell, or when you close the terminal. To give up, choose Stop sign-in.";
  public static readonly terminalSignInNotice: string = "This terminal closes by itself\nonce you're signed in.\nIf it doesn't, type exit.";
  public static readonly terminalSigningInHints: ReadonlyMap<string, string> = new Map([
    ["pi", "In the terminal that opened, type /login in Pi and sign in to the provider of your default model, then type /quit; TeamRun checks the sign-in again once " +
      "Pi quits, if the terminal can tell, or when you close the terminal. To give up, choose Stop sign-in."]]);
  public static readonly terminalSignInNotices: ReadonlyMap<string, string> = new Map([
    ["pi", `Type /login to sign in to the\nprovider of your default model\nin Pi, then /quit.\n${Resources.terminalSignInNotice}`]]);
  public static readonly terminalSignOutNotice: string =
    "TeamRun checks this provider's sign-in again when this tool ends, if the terminal can tell, or when this terminal closes, and closes the terminal once it's signed out.";
  public static readonly terminalSignOutCommandNotice: string =
    "TeamRun closes this terminal and checks this provider's sign-in again when this command ends without an error, if the terminal can tell, or when this terminal closes.";
  public static readonly terminalSigningOutCommandHint: string =
    "Finish signing out in the terminal that opened; TeamRun checks the sign-in again once the command ends without an error, if the terminal can tell, or when you close " +
    "the terminal. To give up, choose Stop sign-out.";
  public static readonly terminalSigningOutHint: string =
    "Sign out in the tool that opened in a terminal, then leave it; TeamRun checks the sign-in again once it ends, if the terminal can tell, or when you close the " +
    "terminal. To give up, choose Stop sign-out.";
  public static readonly terminalInstallNotice: string =
    "TeamRun looks for the tool again when this command ends, if the terminal can tell, or when this terminal closes, and closes the terminal once it finds the tool.";
  public static readonly terminalTitleLimit: number = 200;
  public static readonly notInstalledLabel: string = "Not installed";
  public static readonly unsupportedProviderLabel: string = "Unavailable";
  public static readonly unsupportedProviderHint: string = "TeamRun no longer supports this kind of provider. Remove this provider.";
  public static readonly disabledProviderLabel: string = "Disabled";
  public static readonly disabledProviderHint: string =
    "TeamRun doesn't check its sign-in or read its usage, and its teammates reply only with another provider until you enable it.";
  public static readonly providerDisabledLabel: string = "Provider disabled";
  public static readonly disableProviderLabel: string = "Disable";
  public static readonly enableProviderLabel: string = "Enable";
  public static readonly installLabel: string = "Install";
  public static readonly updateLabel: string = "Update";
  public static readonly cancelInstallLabel: string = "Cancel";
  public static readonly removeLabel: string = "Remove";
  public static readonly keepLabel: string = "Keep";
  public static readonly useResetLabel: string = "Use it";
  public static readonly resetChoicesLabel: string = "Free resets";
  public static readonly andSeparator: string = " and ";
  public static readonly noEndDateText: string = "no end date";
  public static readonly usingResetText: string = "Using your free reset…";
  public static readonly resetFailedText: string = "The reset didn't work. Try again. You won't lose a second reset.";
  public static readonly resetGoneText: string = "That reset was already used or has ended. Look at your limits first.";
  public static readonly usageResetAnswers: ReadonlyMap<string, string> = new Map([
    [UsageResetAnswer.Used, "Done. Your limits show what you have now."],
    [UsageResetAnswer.NothingToReset, "This reset can't give anything back now. You still have it."],
    [UsageResetAnswer.NoneLeft, "That reset was already used or has ended."],
    [UsageResetAnswer.AlreadyUsed, "You already used a free reset. Look at your limits first."],
    [UsageResetAnswer.Unclear, "TeamRun can't tell whether your last try used a reset. Look at your limits first."]
  ]);
  public static readonly removeQuestion: string = "Remove it? Its folder and sign-in stay on this computer.";
  public static readonly providerNameLabel: string = "Name";
  public static readonly providerNameHint: string = "For example, Personal or Work";
  public static readonly chooseProfileLabel: string = "Choose profile folder";
  public static readonly newFolderLabel: string = "New folder";
  public static readonly existingFolderLabel: string = "Existing folder";
  public static readonly existingProfileFolderLabel: string = "Existing profile folder";
  public static readonly newFolderUnnamedHint: string = "TeamRun makes a new folder for the provider in its data folder, named after the provider's name.";
  public static readonly newFolderSignInHint: string = "TeamRun then signs the provider in.";
  public static readonly newFolderInstallHint: string = "Then choose Install here, then Sign in in the provider's menu.";
  public static readonly newFolderCommandStart: string = "TeamRun then opens a terminal where you run ";
  public static readonly newFolderCommandMiddle: string = ", with ";
  public static readonly newFolderCommandEnd: string = " set to that folder.";
  public static readonly hintSeparator: string = " ";
  public static readonly newFolderOwnSignInHint: string = "Sign-in is managed by the provider's own application.";
  public static readonly profileHint: string = "Use the full path to the profile folder. Sign-in is managed by the provider's own application.";
  public static readonly noProviderProfileHint: string = "Choose a provider first; the hint then says where its profile folder usually is.";
  public static readonly profileHints: ReadonlyMap<string, string> = new Map([
    ["codex", "Choose the Codex profile that holds your CLI sign-in (usually the .codex folder in your home directory). TeamRun can sign Codex in too: choose Sign in in the provider's menu."],
    ["claude", "Choose your Claude CLI profile folder (usually .claude). A Claude desktop login does not necessarily sign in this CLI profile: choose Sign in in the provider's menu to sign this profile in " +
      "from a terminal."],
    ["copilot", "Choose your Copilot CLI folder (usually the .copilot folder in your home directory). Copilot CLI keeps its own sign-in: choose Sign in in the provider's menu to sign this profile in " +
      "from a terminal."],
    ["grok", "Choose your Grok home (usually the .grok folder in your home directory); Grok in TeamRun uses its settings, memory, rules, MCP servers and " +
      "sign-in, shared with your own Grok CLI, so signing in here replaces its sign-in and signing out signs it out too; another folder keeps a " +
      "sign-in of its own. TeamRun signs Grok in: after adding the provider, choose Sign in in its menu."],
    ["opencode", "Choose your OpenCode data folder (usually .local/share in your home directory); OpenCode in TeamRun uses your own settings, plugins, MCP servers and " +
      "sign-in, shared with your own OpenCode, so signing out here signs it out too; another folder keeps a sign-in of its own beside the same settings. " +
      "OpenCode signs in in a terminal: after adding the provider, choose Sign in in its menu to run opencode auth login."],
    ["cursor", "Choose an empty folder for this Cursor profile, such as profiles/cursor/default in TeamRun's data folder; your own Cursor setup stays separate. " +
      "Cursor signs in in a terminal: after adding the provider, choose Sign in in its menu to run cursor-agent login for this profile. " +
      "Cursor in TeamRun also starts the MCP servers in your ~/.cursor/mcp.json, outside the profile; Cursor CLI 2026.11.22 has no setting to skip them."],
    ["fx", "Choose your own fx folder (the .fx folder in your home directory); fx in TeamRun uses your own fx, with its sign-in, settings, sessions and " +
      "MCP servers, whatever folder you choose, so TeamRun takes one fx provider per computer. fx signs in in a terminal: after adding the provider, choose " +
      "Sign in in its menu to run fx login, which signs in your own fx."],
    ["antigravity", "Choose an empty folder for this Antigravity profile, such as a new folder under profiles/antigravity in TeamRun's data folder. " +
      "TeamRun runs Google's Antigravity CLI: your own agy when it is 1.5.28 or newer, else its own copy, which Install here puts in place. " +
      "The CLI keeps one sign-in in this computer's keychain, shared with your own agy, so TeamRun takes one Antigravity provider per computer. " +
      "After adding the provider, choose Sign in in its menu to sign in with Google."],
    ["muse", "Choose your Muse Code config folder (usually the .config folder in your home directory); Muse Code in TeamRun uses its settings and your own muse login, " +
      "shared with your own Muse Code. Muse Code signs in in a terminal: choose Sign in in the provider's menu, which runs muse login."],
    ["pi", "Choose your Pi folder (usually the .pi/agent folder in your home directory); Pi in TeamRun uses its settings, sign-ins, sessions and extensions, shared " +
      "with your own Pi, and checks the sign-in of the provider your default model uses. Pi signs in in a terminal: choose Sign in in the provider's menu, then " +
      "type /login in Pi."]
  ]);
  public static readonly sharedSignInProfileHints: ReadonlyMap<string, string> = new Map([
    ["cursor", "Choose an empty folder for this Cursor profile, such as profiles/cursor/default in TeamRun's data folder. On this Mac, Cursor keeps its sign-in in " +
      "the keychain, shared with your own Cursor CLI: signing in here replaces your Cursor CLI's sign-in, and signing out signs it out too. Cursor signs " +
      "in in a terminal: after adding the provider, choose Sign in in its menu to run cursor-agent login for this profile. Cursor in TeamRun also starts the " +
      "MCP servers in your ~/.cursor/mcp.json, outside the profile; Cursor CLI 2026.11.22 has no setting to skip them."]]);
  public static readonly windowsProfileHints: ReadonlyMap<string, string> = new Map([
    ["cursor", "Choose an empty folder for this Cursor profile, such as profiles/cursor/default in TeamRun's data folder; your own Cursor setup stays separate. " +
      "Cursor signs in in a terminal: after adding the provider, choose Sign in in its menu to run cursor-agent login for this profile. " +
      "Cursor in TeamRun also starts the MCP servers in your %USERPROFILE%\\.cursor\\mcp.json, outside the profile; Cursor CLI 2026.11.22 has no setting to skip them."]]);
  public static readonly planChangeHints: ReadonlyMap<string, (profileDir: string | null) => string> = new Map([
    ["copilot", (profileDir: string | null) => Resources.formatCopilotPlanChange(profileDir)]
  ]);
  public static readonly addProviderHint: string = "Connect one of the supported providers using a local profile. After adding it, check it from its menu to verify the connection.";
  public static readonly editProviderHint: string = "A different profile folder clears the last sign-in check, and chats with this provider start fresh sessions.";
  public static readonly providerStatusLabels: Readonly<Record<AuthStatus, string>> = {
    [AuthStatus.Unknown]: "Not checked",
    [AuthStatus.LoggedIn]: "Connected",
    [AuthStatus.LoggedOut]: "Sign-in required",
    [AuthStatus.Expired]: "Sign-in expired",
    [AuthStatus.Error]: "Connection error"
  };
  public static readonly connectedStatusDot: string = "nol-teamrun-status-dot nol-teamrun-status-dot-connected";
  public static readonly neededStatusDot: string = "nol-teamrun-status-dot nol-teamrun-status-dot-needed";
  public static readonly failedStatusDot: string = "nol-teamrun-status-dot nol-teamrun-status-dot-failed";
  public static readonly warningStatusDot: string = "nol-teamrun-status-dot nol-teamrun-status-dot-warning";
  public static readonly quietStatusDot: string = "nol-teamrun-status-dot";
  public static readonly liveStatusDot: string = "nol-teamrun-status-dot nol-teamrun-status-dot-live";
  public static readonly providerStatusDots: Readonly<Record<AuthStatus, string>> = {
    [AuthStatus.Unknown]: Resources.quietStatusDot,
    [AuthStatus.LoggedIn]: Resources.connectedStatusDot,
    [AuthStatus.LoggedOut]: Resources.neededStatusDot,
    [AuthStatus.Expired]: Resources.warningStatusDot,
    [AuthStatus.Error]: Resources.failedStatusDot
  };
  public static readonly checkErrorStatuses: readonly AuthStatus[] = [AuthStatus.Unknown, AuthStatus.LoggedIn];
  public static readonly signInStatuses: readonly AuthStatus[] = [AuthStatus.LoggedOut, AuthStatus.Expired, AuthStatus.Error];
  public static readonly signedOutStatuses: readonly AuthStatus[] = [AuthStatus.LoggedOut, AuthStatus.Expired];
  public static readonly signInAgainStatuses: readonly AuthStatus[] = [AuthStatus.Error];
  public static readonly kindTitleColumns: number = 3;
  public static readonly kindActionColumns: number = 3;
  public static readonly hiddenDisplay: string = "none";
  public static readonly teammateColumnShares: TeammateColumnShares = new TeammateColumnShares(3, 4, 3, 3, 3);
  public static readonly fallbackActionSlots: readonly number[] = [0, 1, 2];
  public static readonly sustainGroupLabel: string = "When usage runs out";
  public static readonly sustainSwitchLabel: string = "Continue elsewhere when a limit is hit";
  public static readonly changeInTeammateLabel: string = "Change in the teammate";
  public static readonly sustainListSelector: string = ".nol-teamrun-fallback-model button, .nol-teamrun-fallback-remove";
  public static readonly sustainHint: string = "Sustain: the teammate stays on an entry until its usage runs out, then goes on with another that has usage left.";
  public static readonly sustainUnreadKindsGroup: string = "Can't read usage limits yet";
  public static readonly fallbackOrderTitle: string = "Fallback order";
  public static readonly fallbackOrderHint: string = "The first entry is the teammate's own choice above; change it there.";
  public static readonly addFallbackLabel: string = "Add";
  public static readonly fallbackPositionColumn: string = "#";
  public static readonly sustainOwnChoiceWay: string = "Own choice";
  public static readonly sustainInUse: string = "In use now";
  public static readonly limitPoolSeparator: string = "/";
  public static readonly sustainSameSessionWay: string = "Same session";
  public static readonly sustainSameSessionUncheckedWay: string = "Same session, not yet checked";
  public static readonly sustainNewSessionWay: string = "New session with handover";
  public static readonly oneAccountLabel: string = "One account at a time";
  public static readonly accountInUseLabel: string = "In use";
  public static readonly accountNextLabel: string = "Next";
  public static readonly accountLeftOutLabel: string = "Left out";
  public static readonly useAccountLabel: string = "Use now";
  public static readonly includeAccountLabel: string = "Include";
  public static readonly leaveAccountOutLabel: string = "Leave out of the order";
  public static readonly accountsResetSoonestLabel: string = "Go on with the account whose usage resets soonest, not the next in the list";
  public static readonly accountLimitsUnreadNote: string = "TeamRun can't read its limits, so teammates come here only with Use now.";
  public static readonly accountUsedUpHint: string = "Its usage is used up";
  public static readonly accountUpGlyph: IconName = "arrow_upward";
  public static readonly accountDownGlyph: IconName = "arrow_downward";
  public static readonly resetsSoonestFirstLabel: string = "Go on with the entry whose usage resets soonest, not the next one in the list";
  public static readonly usageHandOffsTitle: string = "Hand off to";
  public static readonly usageHandOffsHint: string = "When this teammate is out of usage, the first one here with usage left answers instead.";
  public static readonly addUsageHandOffLabel: string = "Add";
  public static readonly usageHandOffPositionColumn: string = "#";
  public static readonly usageHandOffTeammateColumn: string = "Teammate";
  public static readonly usageHandOffsOff: string = "Off: no teammate takes over.";
  public static readonly usageHandOffsHeadingLevel: number = 3;
  public static readonly sustainReasonId: string = "nol-teamrun-sustain-reason";
  public static readonly moveUpLabel: string = "Move up";
  public static readonly fallbackUpSelector: string = ".nol-teamrun-fallback-up";
  public static readonly fallbackDownSelector: string = ".nol-teamrun-fallback-down";
  public static readonly moveDownLabel: string = "Move down";

  public static formatSentChatDestination(chatId: string): string {
    return `chat:${chatId}`;
  }

  public static formatSentReportDestination(teammateId: string, organizationId: string): string {
    return `report:${teammateId}:${organizationId}`;
  }

  public static formatTeammateWorkSummary(pullRequests: number, documents: number, artifacts: number, branch: string | null): string {
    const counts = [Resources.formatCount(pullRequests, "pull request", "pull requests"), Resources.formatCount(documents, "document", "documents"),
      Resources.formatCount(artifacts, "artifact", "artifacts")].join(" · ");
    return Object.isNull(branch) ? counts : `${counts} · on ${branch}`;
  }

  private static formatCount(count: number, one: string, many: string): string {
    return `${count} ${count === 1 ? one : many}`;
  }

  public static formatTeammateChanges(count: number): string {
    return Resources.formatCount(count, "changed file", "changed files");
  }

  public static formatTeammateUpstream(ahead: number, behind: number, upstream: string): string {
    return `${ahead} ahead, ${behind} behind ${upstream}`;
  }

  public static formatTeammateGitMeta(changes: string, upstream: string): string {
    return `${changes} · ${upstream}`;
  }

  public static formatTeammatePullRequestNumber(number: number): string {
    return `#${number}`;
  }

  public static formatActingKey(host: string, place: string | null, owner: string, repository: string, number: number): string {
    return `${host}:${place ?? String.empty}:${owner}/${repository}#${number}`.toLowerCase();
  }

  public static formatActingMenu(number: number): string {
    return `More for #${number}`;
  }

  public static formatActingHeading(question: PullRequestQuestion, number: number): string {
    switch (question.action) {
      case PullRequestAction.Approve:
        return `Approve #${number}?`;
      case PullRequestAction.RequestChanges:
        return `Request changes on #${number}`;
      case PullRequestAction.Close:
        return `Close #${number} without merging?`;
      default:
        return question.skippedRules.length === 0 ? `Merge #${number}?` : `Merge #${number} and skip the rules?`;
    }
  }

  public static formatActingQuestion(heading: string, title: string): string {
    return `${heading} ${title}`;
  }

  public static formatActingConfirm(question: PullRequestQuestion): string {
    if (!question.isLast)
      return "Continue";
    switch (question.action) {
      case PullRequestAction.Approve:
        return "Approve";
      case PullRequestAction.RequestChanges:
        return "Request changes";
      case PullRequestAction.Close:
        return "Close it";
      default:
        return question.isNamed ? "Merge anyway" : "Merge";
    }
  }

  public static formatActingNewer(newer: string, isUntold: boolean): string {
    const done = isUntold ? Resources.actingUntold : Resources.actingNothingDone;
    return `There's a newer commit now, ${newer.slice(0, Resources.actingCommitLength)}. ${done}`;
  }

  public static formatActingCommit(question: PullRequestQuestion): string {
    const commit = question.commitId.slice(0, Resources.actingCommitLength);
    return Object.isNull(question.mergeMethod) ? `On commit\u00A0${commit}`
      : `${Resources.actingMethodLabels[question.mergeMethod]} into ${question.baseBranch}, commit\u00A0${commit}`;
  }

  public static formatActingSkipped(rules: number, unchecked: number): string {
    const skipped = rules === 1 ? "1 rule stands in the way." : `${rules} rules stand in the way.`;
    if (unchecked === 0)
      return skipped;
    return `${skipped} ${unchecked < rules ? `TeamRun can't check ${unchecked} of them.` : rules === 1 ? "TeamRun can't check it." : "TeamRun can't check them."}`;
  }

  public static formatActingCannotMerge(rules: readonly string[]): string {
    return `It can't merge yet: ${new Intl.ListFormat("en-US").format(rules.map(t => `${t.charAt(0).toLowerCase()}${t.slice(1)}`))}.`;
  }

  public static listActingRules(rules: readonly MergeRule[], limit: number = Number.POSITIVE_INFINITY): readonly string[] {
    const unchecked = rules.filter(t => t.kind === MergeRuleKind.Other);
    const named = unchecked.flatMap(t => Object.isNull(t.name) ? [] : [t.name]);
    const lines = [
      ...rules.filter(t => t.kind !== MergeRuleKind.Other).map(t => Resources.formatActingRule(t)),
      ...named.length === 0 ? [] : [`Rules TeamRun can't check: ${named.join(", ")}`],
      ...named.length === unchecked.length ? [] : ["Another rule that GitHub doesn't name"]
    ];
    return lines.length <= limit ? lines : [...lines.slice(0, limit), `${lines.length - limit} more`];
  }

  private static formatActingRule(rule: MergeRule): string {
    switch (rule.kind) {
      case MergeRuleKind.FailedCheck:
        return `The check “${rule.name}” failed`;
      case MergeRuleKind.RunningCheck:
        return `The check “${rule.name}” is still running`;
      case MergeRuleKind.MissingCheck:
        return `The check “${rule.name}” hasn't started`;
      case MergeRuleKind.MissingReview:
        return "An approving review is missing";
      case MergeRuleKind.ChangesRequested:
        return "A reviewer asked for changes";
      case MergeRuleKind.OpenThreads:
        return "A conversation isn't resolved";
      default:
        return "The branch is behind its base branch";
    }
  }

  public static formatChatPullRequestFoldersUnread(reason: string): string {
    return `Couldn't read the folders this chat wrote in: ${reason}`;
  }

  public static formatPullRequestsUnfollowed(reason: string): string {
    return `Couldn't follow the open pull requests live, so they are read on a timer: ${reason}`;
  }

  public static formatPushedRepositoriesUnread(reason: string): string {
    return `Couldn't read the repositories teammates pushed to: ${reason}`;
  }

  public static formatWorkOutcome({ outcome, points, isCommandFailed }: WorkResult): string {
    if (outcome === WorkOutcome.Merged)
      return "Merged";
    if (outcome === WorkOutcome.CheckFailed)
      return "Check failed";
    if (isCommandFailed)
      return "Checked, a command failed";
    return points === 0 ? "Checked" : `Checked, ${points} ${points === 1 ? "point" : "points"} open`;
  }

  public static formatPullRequestEndsUnread(path: string, reason: string): string {
    return `Couldn't read which pull requests of ${path} were merged: ${reason}`;
  }

  public static formatPushedPullRequestsUnread(path: string, reason: string): string {
    return `Couldn't read the open pull requests of ${path} for the pushed branches: ${reason}`;
  }

  public static formatRepositorySignedOut(path: string): string {
    return `Sign in to GitHub to see the pull requests of ${path}`;
  }

  public static formatRepositoryUnseen(path: string): string {
    return `GitHub doesn't show ${path} to the sign-in it's read with`;
  }

  public static formatTeammatePullRequestsUnread(reason: string): string {
    return `Couldn't read this teammate's pull requests: ${reason}`;
  }

  public static formatTeammateIssuesUnread(reason: string): string {
    return `Couldn't read the teammates' issues: ${reason}`;
  }

  public static formatIssuesUnread(path: string, reason: string): string {
    return `Couldn't read the issues of ${path}: ${reason}`;
  }

  public static formatIssueUrl(host: string, path: string, number: number): string {
    return `https://${host}/${path}/issues/${number}`;
  }

  public static formatIssueRepository(owner: string, repository: string): string {
    return `${owner}/${repository}`;
  }

  public static formatIssueName(path: string, number: number): string {
    return `${path}#${number}`;
  }

  public static formatAddIssueTo(name: string): string {
    return `Add issue to ${name}`;
  }

  public static formatRemoveIssueFrom(name: string): string {
    return `Remove from ${name}`;
  }

  public static formatIssueRepositoriesUnread(reason: string): string {
    return `Name the issue's repository too, such as owner/repository#12. ${reason}`;
  }

  public static formatIssueGivenElsewhere(name: string): string {
    return `${name} is given. This chat doesn't work in its repository, so it shows under All chats.`;
  }

  public static formatIssueNotFound(name: string): string {
    return `TeamRun can't find ${name} on GitHub, or your sign-in may not read it.`;
  }

  public static formatNotAnIssue(name: string): string {
    return `${name} is a pull request, not an issue.`;
  }

  public static formatIssueClosed(name: string): string {
    return `${name} is closed already.`;
  }

  public static formatIssuesNotSettled(path: string, reason: string): string {
    return `Couldn't save which issues of ${path} are closed: ${reason}`;
  }

  public static formatPullRequestTextsUnread(path: string, reason: string): string {
    return `Couldn't read which issues the pull requests of ${path} name: ${reason}`;
  }

  public static formatPullRequestTextsLeft(path: string, count: number): string {
    return `Still reading which issues ${count} pull ${count === 1 ? "request" : "requests"} of ${path} ${count === 1 ? "names" : "name"}.`;
  }

  public static formatPullRequestTextUnread(url: string, reason: string): string {
    return `Couldn't read which issues the pull request ${url} names: ${reason}`;
  }

  public static formatCommitsUnread(folder: string): string {
    return `Couldn't read the commits pushed from ${folder}, so some issues may be missing.`;
  }

  public static formatPushLogUnread(folder: string): string {
    return `Couldn't read what was pushed from ${folder}, so some pull requests may be missing.`;
  }

  public static formatPullRequests(count: number): string {
    return Resources.formatCount(count, "pull request", "pull requests");
  }

  public static formatActingUnread(reason: string): string {
    return `GitHub couldn't be read: ${reason}`;
  }

  public static formatActingRefused(reason: string): string {
    return `GitHub refused it: ${reason}`;
  }

  public static formatOpenWork(issues: number, pullRequests: number): string {
    return Resources.listOpenWork(issues, pullRequests).join(" · ");
  }

  public static formatShowMoreWork(issues: number, pullRequests: number): string {
    return `Show ${[...pullRequests === 0 ? [] : [Resources.formatCount(pullRequests, "more pull request", "more pull requests")],
      ...issues === 0 ? [] : [Resources.formatCount(issues, "more issue", "more issues")]].join(" and ")}`;
  }

  public static formatFailedCount(count: number): string {
    return `${count} failed`;
  }

  public static formatWorkGroupKey(scope: string, id: string): string {
    return `${scope}:${id}`;
  }

  public static formatCheckFailed(name: string): string {
    return `${name} failed`;
  }

  public static formatTeammateCounts(name: string, issues: number, pullRequests: number, failing: number, running: number, isUnread: boolean,
    areIssuesUnread: boolean = false): string {
    const counts = [...Resources.listOpenWork(issues, pullRequests), ...failing === 0 ? [] : [`${failing} failing`],
      ...running === 0 ? [] : [`${running} running`], ...isUnread ? ["some pull requests couldn't be read"] : [],
      ...areIssuesUnread ? ["some issues couldn't be read"] : []];
    return counts.length === 0 ? name : `${name}: ${counts.join(", ")}`;
  }

  private static listOpenWork(issues: number, pullRequests: number): readonly string[] {
    return [...issues === 0 ? [] : [Resources.formatCount(issues, "issue", "issues")], ...pullRequests === 0 ? [] : [Resources.formatPullRequests(pullRequests)]];
  }

  public static formatFailureKey(source: string, id: string): string {
    return `${source}:${id}`;
  }

  public static formatNamedFailure(name: string, failure: string): string {
    return `${name}: ${failure}`;
  }

  public static formatTryAgain(source: string): string {
    return `${Resources.tryAgainLabel}: ${source}`;
  }

  public static formatNumberedPullRequest(repository: string, number: number): string {
    return `${repository} #${number}`;
  }

  public static formatPullRequestNumberUnread(path: string, number: number, reason: string): string {
    return `Couldn't read ${path} #${number}: ${reason}`;
  }

  public static formatPullRequestUnread(path: string, branch: string, reason: string): string {
    return `Couldn't read the pull request of ${path} ${branch}: ${reason}`;
  }

  public static formatChatRepositoryUnread(folder: string, reason: string): string {
    return `Couldn't read the Git repository of ${folder}: ${reason}`;
  }

  public static formatForkOriginUnread(path: string, reason: string): string {
    return `Couldn't read which repository ${path} was forked from: ${reason}`;
  }

  public static formatChatBranchUnread(repository: string, reason: string): string {
    return `Couldn't read the branch of ${repository}: ${reason}`;
  }

  public static formatChatPullRequestsModuleMissing(hasGit: boolean, hasGitHub: boolean): string {
    return !hasGit && !hasGitHub ? "The Git and GitHub modules aren't installed, so pull requests don't show."
      : `The ${hasGit ? "GitHub" : "Git"} module isn't installed, so pull requests don't show.`;
  }

  public static formatReviewDecisionMissing(url: string): string {
    return `GitHub gave no review decision for ${url}.`;
  }

  public static formatPullRequestLookMissing(state: string): string {
    return `The GitHub module has no look for a ${state} pull request.`;
  }

  public static formatCreatedPullRequestsUnread(reason: string): string {
    return `Couldn't read the pull requests teammates opened: ${reason}`;
  }

  public static formatPullRequestCount(state: ReferenceState, count: number): string {
    return Resources.formatCount(count, `${Resources.pullRequestStateWords[state]} pull request`, `${Resources.pullRequestStateWords[state]} pull requests`);
  }

  public static formatUncommittedFiles(count: number): string {
    return Resources.formatCount(count, "file", "files");
  }

  public static formatChatLinesUnread(folder: string, message: string): string {
    return `Couldn't read the uncommitted changes in ${folder}: ${message}`;
  }

  public static formatPullRequestLine(number: number, title: string): string {
    return `#${number} ${title}`;
  }

  public static formatCssUrl(address: string): string {
    return `url("${address}")`;
  }

  public static formatLightDark(light: string, dark: string): string {
    return `light-dark(${light}, ${dark})`;
  }

  public static formatGitHubSignInKey(host: string | null, login: string): string {
    return `${host ?? Resources.gitHubReferenceHost}/${login.toLowerCase()}`;
  }

  public static formatPullRequestRepositoryKey(host: string, path: string): string {
    return `${host}/${path}`;
  }

  public static formatForkBranchPrefix(path: string): string {
    return `${path}${Resources.forkBranchSeparator}`;
  }

  public static formatNumberedBranchKey(branch: string, number: number): string {
    return `${branch}#${number}`;
  }

  public static formatPullRequestBranchKey(repository: string, branch: string): string {
    return `${repository}:${branch}`;
  }

  public static formatTeammateDocuments(names: readonly string[]): string {
    const shown = names.slice(0, Resources.teammateDocumentsShown);
    const rest = names.length - shown.length;
    const listed = rest > 0 ? [...shown, `+${rest}`] : shown;
    return `${names.length} ${names.length === 1 ? "file" : "files"} · ${listed.join(Resources.teammateDocumentSeparator)}`;
  }

  public static formatTeammateArtifact(kind: string, title: string): string {
    return `${kind}: ${title}`;
  }

  public static formatClippedContentUnread(method: string, path: string, code: string, error: string): string {
    return `${method} couldn't read ${path} (${code}): ${error}`;
  }

  public static formatTeammateFolderUnread(folder: string, error: string): string {
    return `The teammate's pull requests leave out ${folder}, whose Git state couldn't be read: ${error}`;
  }

  public static formatTeammateFolderUnwatched(folder: string, error: string): string {
    return `The teammate's Git state doesn't follow changes in ${folder}: ${error}`;
  }

  public static formatChatFolderUnwatched(folder: string, error: string): string {
    return `The Git view doesn't follow the first commit in ${folder}: ${error}`;
  }

  public static formatSustainUnavailable(kind: string): string {
    return `TeamRun can't read ${kind}'s usage limits yet, so neither Sustain nor a hand-off can start for this teammate.`;
  }

  public static formatSustainNote(time: string, text: string): string {
    return `${time} ${Resources.timeJoint}${text}`;
  }

  public static formatSustainReset(name: string, time: string): string {
    return `${name} resets ${time}.`;
  }

  public static formatSustainWay(way: string, isInUse: boolean): string {
    return isInUse ? `${way} · ${Resources.sustainInUse}` : way;
  }

  public static formatSustainEntry(position: number, provider: string): string {
    return `entry ${position}, ${provider}`;
  }

  public static formatFallbackField(position: number, field: string): string {
    return `Entry ${position} ${field.toLowerCase()}`;
  }

  public static formatMoveUp(entry: string): string {
    return `Move ${entry} up`;
  }

  public static formatMoveDown(entry: string): string {
    return `Move ${entry} down`;
  }

  public static formatFlagQuote(flag: AnsweredFlag | PersonFlag): string {
    return `${Resources.flagQuoteStart}${flag.line}`;
  }

  public static formatFlagAnswer(quotes: readonly string[], name: string | undefined, text: string): string {
    return `${quotes.join(Resources.paragraphSeparator)}${Resources.paragraphSeparator}${Object.isUndefined(name) ? String.empty : `${Resources.formatMention(name)}${Resources.paragraphSeparator}`}${text}`;
  }

  public static formatNamedFlagQuote(flag: PersonFlag, name: string | undefined): string {
    return [...Object.isUndefined(name) ? [] : [Resources.formatMention(name)], Resources.formatFlagQuote(flag), String.empty].join(Resources.paragraphSeparator);
  }

  public static formatSuggestedAnswerStart(draft: string, flag: PersonFlag, name: string | undefined): string {
    const gap = draft.length === 0 || draft.endsWith(Resources.paragraphSeparator) ? String.empty
      : draft.endsWith(Resources.lineSeparator) ? Resources.lineSeparator : Resources.paragraphSeparator;
    return `${gap}${Resources.formatFlagAnswer([Resources.formatFlagQuote(flag)], name, String.empty)}`;
  }

  public static formatOtherChatFlag(title: string, line: string): string {
    return `${title}: ${line}`;
  }

  public static formatOtherRequests(count: number): string {
    return `${count} more`;
  }

  public static formatNameAt(name: string, time: string): string {
    return `${name}, ${time}`;
  }

  public static formatOthersWait(count: number): string {
    return count === 1 ? " waits" : " wait";
  }

  public static formatMoreFlags(count: number): string {
    return `${count} more`;
  }

  public static formatFlagStatus(label: string, works: boolean, lines: string | null): string {
    return `${label}${works ? ", still working" : String.empty}${Object.isNull(lines) ? String.empty : `: ${lines}`}`;
  }

  public static formatUsageLimitUntil(limit: string | null, time: string | null): string {
    return `${limit ?? "Usage"} limit${Object.isNull(time) ? String.empty : ` until ${time}`}`;
  }

  public static formatStaysThere(names: readonly string[]): string {
    return `${Resources.formatNames(names)} ${names.length === 1 ? "stays: it isn't in its list" : "stay: it isn't in their lists"}`;
  }

  public static formatStopReason(reason: TeammateStopReason, provider: string): string {
    switch (reason) {
      case TeammateStopReason.ProviderDeleted:
        return "Its provider was deleted";
      case TeammateStopReason.ProviderTurnedOff:
        return `${provider} is turned off`;
      case TeammateStopReason.SignedOut:
        return `${provider} is signed out`;
      default:
        return `TeamRun doesn't know ${provider}'s kind of provider`;
    }
  }

  public static formatTeammateCannotAnswer(name: string, reason: string): string {
    return `${name} can't answer here. ${reason}.`;
  }

  public static formatOrganizationHeadcount(teammates: number, departments: number): string {
    return `${teammates === 1 ? "1 teammate" : `${teammates} teammates`} · ${departments === 1 ? "1 unit" : `${departments} units`}`;
  }

  public static formatOrganizationOwnerRole(reports: number): string {
    return reports === 1 ? "Owner · 1 direct report" : `Owner · ${reports} direct reports`;
  }

  public static formatOrganizationDepartmentSummary(statuses: readonly TeammateStatus[]): string {
    const counts = Object.values(TeammateStatus).flatMap(t => {
      const count = statuses.filter(u => u === t).length;
      return count === 0 ? [] : [`${count} ${Resources.teammateStatusLabels[t].toLowerCase()}`];
    });
    return counts.join(" · ");
  }

  public static formatOrganizationCollapseLabel(name: string, open: boolean): string {
    return open ? `Hide ${name}'s members` : `Show ${name}'s members`;
  }

  public static formatOrganizationDeleteDepartment(name: string, parent: string | null): string {
    return Object.isNull(parent) ? `Delete ${name}? Its units move up to report to you, and its members leave every unit.`
      : `Delete ${name}? Its units and members move to ${parent}.`;
  }

  public static formatOrganizationUnitNameLabel(type: NodeType | null): string {
    return Object.isNull(type) ? Resources.organizationDepartmentNameLabel : `${type.name} name`;
  }

  public static formatOrganizationDeleteUnit(type: NodeType | null): string {
    return Object.isNull(type) ? "Delete unit" : `Delete ${type.name}`;
  }

  public static formatOrganizationRemoveUnit(type: NodeType | null): string {
    return Object.isNull(type) ? "Remove unit" : `Remove ${type.name}`;
  }

  public static formatOrganizationEditNamed(name: string): string {
    return `Edit ${name}`;
  }

  public static formatOrganizationTypeColor(type: string): string {
    return `${type}'s color`;
  }

  public static formatOrganizationDeleteNamed(name: string): string {
    return `Delete ${name}`;
  }

  public static formatOrganizationRemoveNamed(name: string): string {
    return `Remove ${name} from the organization`;
  }

  public static formatOrganizationLeaveUnitNamed(name: string, unit: string): string {
    return `Move ${name} out of ${unit}`;
  }

  public static formatOrganizationRemoveFrom(teammate: string, organization: string, reportsTo: string | null): string {
    const reports = Object.isNull(reportsTo) ? String.empty : ` The teammates and units under ${teammate} will report to ${reportsTo}.`;
    return `Remove ${teammate} from ${organization}? ${teammate} keeps its chats and can be added back.${reports}`;
  }

  public static formatOrganizationMoveLabel(name: string): string {
    return `Who ${name} reports to`;
  }

  public static formatOrganizationRemoveMember(teammate: string, department: string): string {
    return `Move ${teammate} out of ${department}? ${teammate} will report to you.`;
  }

  public static formatOrganizationHidden(count: number): string {
    return count === 1 ? "1 member hidden" : `${count} members hidden`;
  }

  public static formatOrganizationCardShows(name: string): string {
    return `${name}'s card shows`;
  }

  public static formatOrganizationWorksIn(name: string, place: string): string {
    return `${name} works in ${place}`;
  }

  public static formatOrganizationCardMenu(name: string): string {
    return `Choose what ${name}'s card shows and where ${name} works`;
  }

  public static formatOrganizationRoleIn(role: string | null, department: string | null): string | null {
    const parts = [role, department].filter(t => !Object.isNull(t) && t.length > 0);
    return parts.length === 0 ? null : parts.join(" · ");
  }

  public static formatOrganizationNowFor(milliseconds: number, more: number): string {
    const seconds = Math.max(0, Math.floor(milliseconds / 1000));
    const lasted = seconds < 60 ? `${seconds} s` : seconds < 3600 ? `${Math.floor(seconds / 60)} min`
      : `${Math.floor(seconds / 3600)} h ${Math.floor(seconds % 3600 / 60)} min`;
    return more > 0 ? `${lasted} +${more}` : lasted;
  }

  public static formatOrganizationUsage(used: number): string {
    return `${Math.round(used * Resources.wholePercent)}%`;
  }

  public static formatOrganizationModel(model: string, effort: string | null): string {
    return [ProviderModel.nameOf(model), effort].filter(t => !Object.isNull(t)).join(Resources.titleSeparator);
  }

  public static formatOrganizationDetailsLabel(name: string): string {
    return `${name}'s details`;
  }

  public static formatOrganizationDetailsUsage(used: number, limit: string): string {
    return `${Resources.formatOrganizationUsage(used)} used${Resources.titleSeparator}${limit}`;
  }

  public static formatRemove(entry: string): string {
    return `Remove ${entry}`;
  }

  public static formatAbilitySettingId(ability: string): string {
    return `teamrun.providers.${ability.charAt(0).toLowerCase()}${ability.slice(1)}`;
  }

  public static formatAbilitySettingDescription(section: string, answer: string): string {
    return `${section}: ${answer}`;
  }

  private static readonly browserWent: Readonly<Record<string, BrowserStepWords>> = {
    back: new BrowserStepWords("Went back", "Going back", "Didn't go back"),
    forward: new BrowserStepWords("Went forward", "Going forward", "Didn't go forward"),
    reload: new BrowserStepWords("Reloaded the page", "Reloading the page", "Didn't reload the page")
  };
  private static readonly browserReads: Readonly<Record<string, BrowserStepWords>> = {
    browser_snapshot: new BrowserStepWords("Read", "Reading", "read"),
    browser_screenshot: new BrowserStepWords("Took a screenshot of", "Taking a screenshot of", "take a screenshot of"),
    browser_console: new BrowserStepWords("Read the console of", "Reading the console of", "read the console of"),
    browser_wait_for: new BrowserStepWords("Waited on", "Waiting on", "wait on")
  };
  private static readonly browserStale: Readonly<Record<string, string>> = {
    browser_click: "the page changed before the click, so nothing was clicked",
    browser_type: "the page changed before the typing, so nothing was typed"
  };

  public static formatAbilityOnPlatform(platform: string, answer: string, note: string | null): string {
    return Object.isNull(note) ? `${platform}: ${answer}` : `${platform}: ${answer}. ${note}`;
  }

  public static formatReason(reason: string): string {
    const sentence = `${reason.charAt(0).toUpperCase()}${reason.slice(1)}`;
    return Resources.sentenceEnds.includes(sentence.slice(-1)) ? sentence : `${sentence}.`;
  }

  public static formatAcpIconMask(icon: string): string {
    return `url("${icon}")`;
  }

  public static formatTitleModelOption(provider: string, model: string): string {
    return `${provider}: ${model}`;
  }

  public static formatRequestCardSelector(approvalId: string): string {
    return `[${Resources.approvalIdAttribute}="${CSS.escape(approvalId)}"]`;
  }

  public static formatApprovalKind(provider: string, kind: string): string {
    return `${provider}${Resources.titleSeparator}${kind}`;
  }

  public static formatServedRequester(module: string, tool: string, teammate: string, chat: string | null): string {
    const who = Object.isNull(chat) ? teammate : `${teammate} in "${chat}"`;
    return [Resources.permissionModuleNames[module] ?? module, tool, who].join(Resources.titleSeparator);
  }

  public static formatApprovalNativeKind(nativeKind: string): string {
    return `Kind: ${nativeKind}`;
  }

  public static formatApprovalListed(name: string): string {
    return `${name} (`;
  }

  public static formatApprovalChange(kind: string, path: string): string {
    return `${Resources.approvalChangeVerbs.get(kind) ?? Resources.approvalOtherChangeVerb} ${path}`;
  }

  public static formatTimeLimit(milliseconds: number): string {
    const seconds = milliseconds / Resources.secondMilliseconds;
    const minutes = Math.floor(seconds / 60);
    return [minutes > 0 ? Resources.formatCount(minutes, "minute", "minutes") : String.empty,
      seconds % 60 > 0 ? Resources.formatCount(seconds % 60, "second", "seconds") : String.empty].filter(t => !String.isNullOrEmpty(t)).join(" ");
  }

  public static formatApprovalServerName(server: string): string {
    return `the ${server} MCP server`;
  }

  public static formatApprovalToolName(tool: string): string {
    return `tool "${tool}"`;
  }

  public static formatApprovalUnsaid(provider: string): string {
    return `${provider} didn't say what it will do: the request has no input and no changes.`;
  }

  public static formatApprovalFilesUnnamed(provider: string): string {
    return `${provider} didn't say which files it wants to change. If you allow this, it can change any of them.`;
  }

  public static formatApprovalTarget(tool: string): string {
    return `${tool}: `;
  }

  public static formatVariable(name: string, value: string): string {
    return `${name}=${value}`;
  }

  public static formatQuoted(text: string): string {
    return `"${text}"`;
  }

  public static formatAcpListOld(failure: string): string {
    return `This list may be out of date: ${failure}`;
  }

  public static formatAcpLocalVariableInvalid(name: string): string {
    return `"${name}" can't be a variable's name. A name is a letter or _, then letters, digits or _.`;
  }

  public static formatStopSubAgent(description: string): string {
    return `${Resources.stopSubAgentLabel} ${description}`;
  }

  public static formatUnseenCharacter(codePoint: number): string {
    return `\\u{${codePoint.toString(16).toUpperCase().padStart(4, "0")}}`;
  }

  public static formatPermissionDetailHeading(label: string): string {
    return `${label}:`;
  }

  public static formatPermissionDetail(label: string, value: string | null): string {
    return `${label}: ${value ?? Resources.secretDetailValue}`;
  }

  public static formatRefusedModeValue(name: string): string {
    return `refused:${name}`;
  }

  public static formatShellRunUnknown(language: string): string {
    return `TeamRun doesn't know which shell runs a code block marked ${language}, so it didn't run.`;
  }

  public static formatCodexSetup(url: string): string {
    return `[mcp_servers.teamrun]\nurl = ${JSON.stringify(url)}\nbearer_token_env_var = "TEAMRUN_TOKEN"`;
  }

  public static formatClaudeSetup(url: string): string {
    return JSON.stringify({ mcpServers: { teamrun: { type: "http", url, headers: { Authorization: "Bearer ${TEAMRUN_TOKEN}" } } } }, null, 2);
  }

  public static formatTaskWakeLabel(kind: string, name: string | null, ending: string | null, teammateName: string | null = null): string {
    if (kind === ProtocolResources.wakeUnreachedTask) {
      const writer = teammateName ?? "a teammate";
      const missed = name ?? "its teammate";
      if (ending === ProtocolResources.wakeUnansweredEnd)
        return `${teammateName ?? "A teammate"} got no answer from ${missed}`;
      return Object.isNull(ending) ? `Told ${writer} that its message didn't reach ${missed}` : `A message from ${writer} didn't reach ${missed}`;
    }
    if (kind === ProtocolResources.wakeReminderTask)
      return `Reminder for ${name ?? "an earlier time"}${Object.isNull(ending) ? String.empty : `${Resources.workSeparator}Not started: ${ending}`}`;
    const command = kind === ProtocolResources.wakeCommandTask;
    const work = Object.isNull(name) ? `${command ? "A background task" : "A sub-agent"} of this chat` : `${command ? "Background task" : "Sub-agent"} "${name}"`;
    const words = Object.isNull(ending) && !command ? Resources.workDidNotComeBack : Resources.formatWorkEnding(ending);
    return words.length === 0 ? work : `${work}${Resources.workSeparator}${words}`;
  }

  public static formatWaitingNotice(notice: WaitingNotice): string {
    const { kind, name } = notice;
    if (kind === WaitingNoticeKind.Chat)
      return Object.isNull(name) ? "The work in another chat ended" : `The work in "${name}" ended`;
    if (kind === WaitingNoticeKind.Unreached)
      return Object.isNull(name) ? "A message reached no one" : `A message didn't reach ${name}`;
    const work = kind === WaitingNoticeKind.Command ? "Background task" : "Sub-agent";
    return Object.isNull(name) ? `${work} ended` : `${work} "${name}" ended`;
  }

  public static formatTasksWakeLabel(count: number, failed: number, agents: number = 0, reminders: number = 0, unreached: number = 0): string {
    const finished = count - agents - reminders - unreached;
    return [
      ...finished === 0 ? [] : [Resources.formatBackgroundTasks(finished)],
      ...agents === 0 ? [] : [Resources.formatWorkSubAgents(agents)],
      ...reminders === 0 ? [] : [Resources.formatWorkReminders(reminders)],
      ...unreached === 0 ? [] : [Resources.formatWorkTeamRunNotes(unreached)],
      ...failed === 0 ? [] : [Resources.formatWorkFailed(failed)]
    ].join(Resources.workSeparator);
  }

  public static formatWorkEnding(ending: string | null): string {
    if (Object.isNull(ending))
      return Resources.workStopped;
    const code = Resources.workExitPattern.exec(ending)?.[1];
    if (!Object.isUndefined(code))
      return code === "0" ? String.empty : `${Resources.workFailed} (exit code ${code})`;
    const signal = Resources.workSignalPattern.exec(ending)?.[1];
    if (!Object.isUndefined(signal))
      return `${Resources.workStopped} (${signal})`;
    if (Resources.workUnstartedPattern.test(ending))
      return `${Resources.workFailed}: ${ending.replace(Resources.workUnstartedPattern, String.empty)}`;
    const task = Resources.workTaskPattern.exec(ending)?.[1];
    if (task === Resources.workCompletedTask)
      return String.empty;
    const words = task ?? ending;
    return `${words.slice(0, 1).toUpperCase()}${words.slice(1)}`;
  }

  public static formatWakeReplyOutcome(status: MessageStatus, ending: WakeEnding | null): string {
    if (ending?.isStop === true) {
      const by = `by ${ending.stoppedBy ?? "you"}`;
      return ending.count === 1 ? `Stopped ${by}` : `${ending.count} replies stopped ${by}`;
    }
    const words = status === MessageStatus.Completed ? "Didn't start" : status;
    return Object.isNullOrUndefined(ending?.reason) ? words : `${words}: ${ending.reason}`;
  }

  public static formatAskedMessages(asked: readonly AskedMessage[]): string {
    const lines = asked.map(t => `- ${t.text.replace(Resources.markdownPunctuationPattern, Resources.markdownPunctuationEscape)}${t.isUnread ? " (not read)" : String.empty}`);
    return `${asked.length === 1 ? "For the message:" : "For the messages:"}${Resources.paragraphSeparator}${lines.join(Resources.lineSeparator)}`;
  }

  public static formatWakeReplyHeading(name: string, status: MessageStatus, text: string | null, ending: WakeEnding | null = null): string {
    if (status !== MessageStatus.Completed || !Object.isNull(ending))
      return `${name}${Resources.wakeOutcomeSeparator}${Resources.formatWakeReplyOutcome(status, ending)}`;
    return Object.isNull(text) ? `${name} replied without text.` : `${name} replied:`;
  }

  public static formatSenderToggleLabel(title: string | null): string {
    return `${Resources.wakeMessageWord} ${Object.isNull(title) ? Resources.senderChatGone : Resources.formatSenderChat(title)}`;
  }

  public static formatOpenSenderChat(title: string): string {
    return `Open ${title}`;
  }

  public static formatWakeLostReplies(count: number): string {
    return `TeamRun restarted before its ${count} replies.`;
  }

  public static formatNoReplyChats(count: number): string {
    return `No reply from ${count} chats`;
  }

  public static formatWakeChatNote(count: number, deleted: boolean): string {
    if (deleted)
      return "It was deleted before it replied.";
    return count === 1 ? "TeamRun restarted before it replied." : `TeamRun restarted before its ${count} replies.`;
  }

  public static formatSenderChat(title: string): string {
    return `from ${title}`;
  }

  public static formatSentNames(names: readonly string[], reply: boolean = false): string {
    return `${reply ? Resources.replyToWords : Resources.sentToWord} ${names.length === 0 ? Resources.sentTeammateName : names.join(Resources.wakeNamesSeparator)}`;
  }

  public static backgroundStepWordsOf(title: string): ToolStepWords {
    return new ToolStepWords(`Starting in the background: ${title}`, `Started in the background: ${title}`, `start in the background: ${title}`);
  }

  public static formatSendStep(title: string, names: readonly string[]): string {
    if (names.length === 0)
      return title;
    const others = names.length - Resources.namedRecipients;
    const last = others > 0 ? `${others} ${others === 1 ? "other" : "others"}` : names.at(-1);
    const first = names.slice(0, others > 0 ? Resources.namedRecipients : -1);
    return `${title} to ${first.length === 0 ? last : `${first.join(", ")} and ${last}`}`;
  }

  public static shortWorkOf(label: string): string {
    return Resources.workDurationPattern.exec(label)?.[1] ?? label;
  }

  public static formatSentCount(count: number): string {
    return `${Resources.formatSentTotal(count)} to `;
  }

  public static formatSentTotal(count: number): string {
    return count === 1 ? "1 message" : `${count} messages`;
  }

  public static formatSentPart(count: number, names: readonly string[]): string {
    return `sent ${Resources.formatSentCount(count)}${names.join(Resources.wakeNamesSeparator)}`;
  }

  public static formatReplyFrom(name: string): string {
    return `${Resources.replyFromWord} ${name}`;
  }

  public static formatGroupedCount(count: number): string {
    return `${count} ${count === 1 ? "message" : "messages"}`;
  }

  public static formatGroupedSent(sentCount: number): string {
    return sentCount === 0 ? String.empty : ` · ${sentCount} sent`;
  }

  public static formatOngoing(title: string): string {
    return title.endsWith(Resources.ellipsis) ? title : `${title}${Resources.ellipsis}`;
  }

  public static formatStopReplies(count: number): string {
    return count < 2 ? Resources.cancelReplyLabel : count === 2 ? "Stop both replies" : `Stop all ${count} replies`;
  }

  public static formatNames(names: readonly string[]): string {
    return names.length < 2 ? names.join(String.empty) : `${names.slice(0, -1).join(", ")} and ${names.slice(-1).join(String.empty)}`;
  }

  public static formatGroupedTimes(times: string): string {
    return `${Resources.timeJoint}${times}`;
  }

  public static formatSentChat(title: string): string {
    return `in ${title}`;
  }

  public static formatOrganizationPlace(place: string): string {
    return `· ${place}`;
  }

  public static formatSentToggleLabel(title: string | null): string {
    return `${Resources.wakeMessageWord} ${Object.isNull(title) ? Resources.sentToggleChatGone : `to ${title}`}`;
  }

  public static formatImagesNotSeen(names: readonly string[]): string {
    return `${names.join(", ")} won't see the attached images: ${names.length === 1 ? "its model doesn't" : "their models don't"} take images.`;
  }

  public static formatSessionResetLine(teammate: string | null, by: string | null, time: string): string {
    return `${Object.isNull(teammate) ? "Context" : `${teammate}'s context`} reset by ${by ?? "you"} · ${time}`;
  }

  public static formatUseOwnSettings(teammate: string): string {
    return `Use ${teammate}'s own settings`;
  }

  public static formatAnswerLineNext(heading: string | null): string {
    return Object.isNull(heading) ? "Next:" : `Next: ${heading}`;
  }

  public static formatKeysHidden(terminal: string | null): string {
    return `Keys hidden${Resources.titleSeparator}Send keys to ${terminal ?? Resources.unnamedTerminal}`;
  }

  public static formatAnswerLineRisk(risk: PermissionRisk): string {
    return `${risk} risk`;
  }

  public static formatAnsweredWith(label: string): string {
    return `You chose "${label}"`;
  }

  public static formatChangeCounts(additions: number, deletions: number): string {
    return `+${additions} -${deletions}`;
  }

  public static formatAnsweredFolder(folder: string): string {
    return `in ${folder}`;
  }

  public static formatAnsweredRun(count: number, noun: string, outcomes: ReadonlyMap<string, number>): string {
    const counted = `${count} ${noun}s`;
    const [only, ...others] = outcomes.keys();
    return others.length === 0 ? `${counted} ${only}` : `${counted}: ${[...outcomes].map(([outcome, times]) => `${times} ${outcome}`).join(", ")}`;
  }

  public static formatRequestTally(answers: ReadonlyMap<string, number>): string {
    return [...answers].map(([answer, count], index) => index > 0 ? `${count} ${answer}` : `${count} ${Resources.answeredRequest}${count === 1 ? String.empty : "s"} ${answer}`).join(", ");
  }

  public static formatOnlyInThisChat(settings: string, own: string): string {
    return `${settings} in this chat, otherwise ${own}`;
  }

  public static formatMemberSettingsLine(teammate: string, by: string | null, provider: string | null, defaultOf: string | null, values: readonly string[],
    time: string): string {
    const chosen = values.length === 0 ? String.empty : ` with ${values.join(", ")}`;
    const what = !Object.isNull(provider) ? `changed ${teammate} to ${provider}${chosen} in this chat`
      : !Object.isNull(defaultOf) ? `changed ${teammate} to the default model of ${defaultOf} in this chat`
      : values.length === 0 ? `changed ${teammate} back to their own settings in this chat` : `set ${teammate}'s ${values.join(", ")} for this chat`;
    return `${by ?? "You"} ${what} · ${time}`;
  }

  public static formatSessionCompactionFailedLine(text: string, time: string): string {
    return `${text.replace(Resources.closingFullStopPattern, String.empty)} · ${time}`;
  }

  public static formatSessionCompactedLine(teammate: string | null, through: string | null, time: string, newSession: boolean = false): string {
    const covers = Object.isNull(through) ? String.empty : ` · the summary covers the chat up to ${through}`;
    const how = newSession ? " into a new session" : String.empty;
    return `${Object.isNull(teammate) ? "Session" : `${teammate}'s session`} compacted by TeamRun${how}${covers} · ${time}`;
  }

  public static formatNoticeKey(action: string, target: string): string {
    return `${action}${Resources.noticeKeySeparator}${target}`;
  }

  public static formatChatPageNotChanged(conversationId: string, failure: string): string {
    return `TeamRun could not open or close chat ${conversationId}'s Browser page: ${failure}.`;
  }

  public static formatProjectsLayoutNotRead(failure: string): string {
    return `TeamRun could not read the projects' layout, so it keeps the changes made since and reads it again at the next change or resync: ${failure}.`;
  }

  public static formatProjectsLayoutNotSaved(failure: string): string {
    return `TeamRun could not save the projects' layout, so the change stays in this window only: ${failure}.`;
  }

  public static formatNoticeNotPosted(kind: string, failure: string): string {
    return `TeamRun could not post a ${kind} notification: ${failure}.`;
  }

  public static formatOrganizationFlowDepartmentKey(departmentId: string): string {
    return `department:${departmentId}`;
  }

  public static formatOrganizationFlowSendId(sendId: string): string {
    return `send:${sendId}`;
  }

  public static formatOrganizationFlowId(messageId: string, outbound: boolean): string {
    return `${messageId}:${outbound ? "out" : "in"}`;
  }

  public static formatClippedDetailKey(messageId: string, sequence: number): string {
    return `${messageId}:${sequence}`;
  }

  public static formatOutputShown(shown: number, length: number): string {
    return `Showing the first ${shown.toLocaleString("en-US")} of ${length.toLocaleString("en-US")} characters.`;
  }

  public static formatContentReadStalled(path: string, offset: number): string {
    return `Reading ${path} stopped advancing at ${offset}.`;
  }

  public static formatQualifiedName(name: string): string {
    return `${Resources.moduleId}${Resources.nameSeparator}${name.charAt(0).toLowerCase()}${name.slice(1)}`;
  }

  public static formatDraftsNotSaved(titles: readonly string[], reasons: readonly string[]): string {
    const named = new Intl.ListFormat("en-US").format(titles.map(t => `“${t}”`));
    const why = reasons.map(t => Resources.formatReason(t)).join(Resources.hintSeparator);
    return `Your unsent ${titles.length === 1 ? "message" : "messages"} in ${named} couldn't be saved. ${why}`;
  }

  public static formatKeptMessageName(title: string): string {
    const points = [...title];
    const named = points.length > Resources.keptTitleLimit ? `${points.slice(0, Resources.keptTitleLimit).join(String.empty)}${Resources.ellipsis}` : title;
    return `Your unsent message in “${named}”`;
  }

  public static formatKeptTextNotUsed(failure: string): string {
    return `TeamRun couldn't use an unsent message kept on this device: ${failure}`;
  }

  public static formatClosedUnsaved(failure: string): string {
    return `TeamRun closed a window although saving an unsent message failed: ${failure}`;
  }

  public static formatDraftNotSaved(error: string): string {
    return `${Resources.draftNotSaved} ${error}`;
  }

  public static formatDraftUnreadable(error: string): string {
    return `${Resources.draftUnreadable} ${error}`;
  }

  public static formatOrganizationChat(name: string): string {
    return `Chat with ${name}`;
  }

  public static formatOrganizationMessageNamed(name: string): string {
    return `Message ${name}`;
  }

  public static formatOrganizationEditType(name: string): string {
    return `Edit ${name}`;
  }

  public static formatOrganizationDepartmentOption(name: string, type: NodeType | null): string {
    return Object.isNull(type) ? name : `${name} (${type.name})`;
  }

  public static formatOrganizationLeaderOption(name: string, department: string): string {
    return `${name} (leads ${department})`;
  }

  public static formatOrganizationMissed(names: readonly string[], isInBox: boolean): string {
    return isInBox ? `This message didn't reach ${Resources.formatNames(names)}. Send it again to reach ${names.length === 1 ? "that teammate" : "them"}.`
      : `An earlier message didn't reach ${Resources.formatNames(names)}. The box has changed since, so sending goes to everyone.`;
  }

  public static formatOrganizationLeftDraft(names: readonly string[]): string {
    return names.length === 0 ? "You wrote this to a group without teammates, and it isn't sent:"
      : `You wrote this to ${Resources.formatNames(names)}, and it isn't sent:`;
  }

  public static formatOrganizationReach(count: number): string {
    return count === 1 ? "Goes to 1 teammate" : `Goes to ${count} teammates`;
  }

  public static formatOrganizationRecipientsKey(organizationId: string, teammateIds: readonly string[]): string {
    return `organization:${organizationId}:${[...teammateIds].sort().join(",")}`;
  }

  public static formatOrganizationDraftKey(organizationId: string, target: OrganizationTarget): string {
    return `organization:${organizationId}:${target.kind}:${String(target.id)}`;
  }

  public static formatOrganizationChatKey(organizationId: string, teammateId: string): string {
    return `${organizationId}/${teammateId}`;
  }

  public static formatDepartmentsKey(organizationId: string): string {
    return `departments:${organizationId}`;
  }

  public static formatOrganizationExplorerKey(organizationId: string): string {
    return `organization:${organizationId}`;
  }

  public static formatOrganizationChatNotOpened(message: string): string {
    return `The Explorer couldn't open the Organization chat: ${message}`;
  }

  public static formatNameTooLong(limit: number): string {
    return `A name can have at most ${limit} characters.`;
  }

  public static formatOrganizationActionFailed(message: string): string {
    return `The Explorer couldn't change the organization: ${message}`;
  }

  public static formatDeleteOrganizationText(name: string): string {
    return `Delete ${name}? Its units go, and its teammates leave it. The teammates themselves and their chats stay.`;
  }

  public static formatOrganizationFanOutRetry(text: string, sources: readonly string[]): string {
    return JSON.stringify([text, sources]);
  }


  public static formatValueKind(value: unknown): string {
    return Object.isNull(value) ? Resources.nullKind : typeof value;
  }

  public static formatListNotArray(kind: string): string {
    return `The runtime part answered a list with a value of kind ${kind}, which isn't a list.`;
  }

  public static formatTeammateProviderMissing(teammateId: string, providerId: string): string {
    return `Teammate ${teammateId} answers through provider ${providerId}, which isn't listed.`;
  }

  public static formatViewedImageMissing(key: string): string {
    return `Image ${key} isn't among the images to view.`;
  }

  public static formatSegmentDetailMissing(kind: string): string {
    return `A reply's ${kind} segment has no detail of its own.`;
  }

  public static formatHistoryReadMismatch(start: number, end: number): string {
    return `The messages from ${start} to ${end - 1} did not come back in order.`;
  }

  public static formatDataUrl(mediaType: string, data: string): string {
    return `data:${mediaType};base64,${data}`;
  }

  public static formatStepEnded(title: string, status: ToolCallStatus): string {
    return `${title}: ${Resources.stepEndedLabels[status]}`;
  }

  public static formatStepEndedKey(id: string, status: ToolCallStatus): string {
    return `${Resources.stepEndedKeyPrefix}${id}-${status}`;
  }

  public static formatImageFileName(name: string, mediaType: string): string {
    return Resources.imageExtensionPattern.test(name) ? name : `${name}${Resources.imageExtensions[mediaType] ?? String.empty}`;
  }

  public static fileTargetsIn(text: string): readonly string[] {
    return [...text.matchAll(Resources.fileTargetPattern)].flatMap(t => t.slice(1).filter(Object.isString));
  }

  public static fileExtensionOf(name: string): string {
    const dot = name.lastIndexOf(".");
    return dot > 0 ? name.slice(dot) : String.empty;
  }

  public static fileStemOf(name: string): string {
    return name.slice(0, name.length - Resources.fileExtensionOf(name).length);
  }

  public static formatAttachedFileTip(name: string, path: string): string {
    return `${name}, saved as ${path}`;
  }

  public static formatUnusedFiles(count: number): string {
    return count === 1 ? "1 file" : `${count} files`;
  }

  public static formatUnusedTotal(files: number, size: string, checkpoints: number): string {
    const inFiles = `${size} in ${Resources.formatUnusedFiles(files)}`;
    const inCheckpoints = `${Resources.formatFileSize(checkpoints)} in checkpoints`;
    return checkpoints === 0 ? inFiles : files === 0 ? inCheckpoints : `${inFiles}, ${inCheckpoints}`;
  }

  public static formatUnusedCheckpoints(folder: string | null): string {
    return Object.isNull(folder) ? "these checkpoints" : `the checkpoints of the folder “${folder}”`;
  }

  public static formatUnusedCheckpointsQuestion(folder: string | null, size: string): string {
    return `This deletes ${size} of checkpoints${Object.isNull(folder) ? String.empty : ` of the folder “${folder}”`} for good. You can't go back to earlier versions of these files after that. Your files as they are now don't change.`;
  }

  public static formatUnusedCheckpointsHeldUp(folder: string | null): string {
    return `TeamRun didn't delete ${Resources.formatUnusedCheckpoints(folder)}. It stopped while putting files back, and some of those files may be only in these checkpoints.`;
  }

  public static formatUnusedGiveUpHeldUp(folder: string | null): string {
    return `TeamRun didn't delete ${Resources.formatUnusedCheckpoints(folder)}. It can't move the files it had put aside there. Close the programs that use them. Then try again.`;
  }

  public static formatUnusedCheckpointsKept(folder: string | null): string {
    return `TeamRun didn't delete ${Resources.formatUnusedCheckpoints(folder)}. A project or a chat may use them now.`;
  }

  public static formatUnusedFinishKept(folder: string | null): string {
    return `TeamRun didn't finish putting files back in ${Resources.formatUnusedFolder(folder)}. A project or a chat may use it now.`;
  }

  public static formatUnusedFolder(folder: string | null): string {
    return Object.isNull(folder) ? "this folder" : `the folder “${folder}”`;
  }

  public static formatUnusedFinishText(folder: string): string {
    return `TeamRun stopped while putting files back in ${folder}. Some files there may be missing or old. TeamRun can put back the rest now. `
      + "If it can't, it undoes what it had started. Files you changed since then stay as they are.";
  }

  public static formatUnusedFinished(isFinished: boolean, notPutBack: string): string {
    const done = isFinished ? "All files are put back." : "TeamRun couldn't put back all files, so it undid what it had started.";
    return [done, notPutBack, "You can delete these checkpoints now."].filter(t => t !== String.empty).join(" ");
  }

  public static formatUnusedFinishBlocked(folder: string, paths: readonly string[]): string {
    const isOne = paths.length === 1;
    const more = paths.length - Resources.unusedNamedFiles;
    const names = `${paths.slice(0, Resources.unusedNamedFiles).join(Resources.unusedNamesSeparator)}${more > 0 ? ` and ${more} more` : String.empty}`;
    return `TeamRun can't put back ${isOne ? "this file" : "these files"} in ${folder}: ${names}. `
      + `Close the programs that use ${isOne ? "it" : "them"}. Then try again.`;
  }

  public static formatUnusedFinishStuck(folder: string, own: string): string {
    return `TeamRun is done with the files in ${folder}, but it can't remove its own folder “${own}” there. `
      + "Close the programs that use it. Then try again.";
  }

  public static formatUnusedNotFound(folder: string): string {
    return `TeamRun can't find ${folder}.`;
  }

  public static formatUnusedFinishGone(folder: string): string {
    return `${Resources.formatUnusedNotFound(folder)} If it's on another drive, connect the drive. If you moved it, move it back. Then try again.`;
  }

  public static formatUnusedFinishOther(folder: string): string {
    return `${Resources.formatSentenceStart(folder)} isn't the one TeamRun was putting files back in. If you moved that one, move it back. Then try again.`;
  }

  public static formatUnusedFinishUnreadable(folder: string): string {
    return `TeamRun can't read its notes about ${folder}, so it can't finish.`;
  }

  public static formatUnusedGiveUpGone(folder: string): string {
    return `${Resources.formatUnusedNotFound(folder)} TeamRun had moved some of your files aside. They may still be in it, in a folder whose name starts with “.~”.`;
  }

  public static formatUnusedGiveUpText(folder: string): string {
    return `${Resources.formatSentenceStart(folder)} stays as it is now, with only some files put back. `
      + "The files TeamRun had moved aside go into a new folder in it, “Files not put back”.";
  }

  public static formatUnusedGiveUpUnreadable(folder: string): string {
    return `${Resources.formatSentenceStart(folder)} stays as it is now. Some files may not be put back. `
      + "The files TeamRun had moved aside stay there too, in a folder whose name starts with “.~” or in “Files not put back”.";
  }

  public static formatUnusedGiveUpStuck(folder: string, own: string): string {
    return `TeamRun is done with the files in ${folder}. Its own folder “${own}” may stay there.`;
  }

  public static formatUnusedGiveUpLoss(size: string): string {
    return `Files that are only in these checkpoints (${size}) are lost for good.`;
  }

  public static formatNotPutBack(folders: readonly FilesNotPutBack[]): string {
    return folders.map(t => t.isInPlace ? Resources.formatLeftInPlace(t.paths, Resources.formatNotPutBackFiles(t.paths))
      : `${Resources.formatOtherVersions(t.paths)} in the folder “${t.folder}”.`).join(" ");
  }

  public static formatNotPutBackCount({ isInPlace, paths }: NotPutBackNotice): string {
    if (isInPlace)
      return `${Resources.formatLeftInPlace(paths, paths.length > 1 ? `${paths.length} files` : Resources.formatNotPutBackFiles(paths))} `
        + `Look at ${paths.length === 1 ? "it" : "them"} in`;
    return `${paths.length > 1 ? `Other versions of ${paths.length} files are` : Resources.formatOtherVersions(paths)} in the folder`;
  }

  public static formatNotPutBackFolder({ folder, isInPlace }: NotPutBackNotice): string {
    return isInPlace ? Resources.notPutBackChatFolder : `“${folder}”`;
  }

  public static formatNotPutBackNames(paths: readonly string[]): string {
    const more = paths.length - Resources.notPutBackNamedFiles;
    const names = paths.slice(0, Resources.notPutBackNamedFiles).join(Resources.unusedNamesSeparator);
    return more > 0 ? `${names} and ${more} more` : names;
  }

  public static formatNotPutBackDescription(paths: readonly string[], action: string): string {
    return paths.length > 1 ? `${Resources.formatNotPutBackNames(paths)}. ${action}` : action;
  }

  public static formatUnusedDeleted(notPutBack: readonly FilesNotPutBack[], leftFolders: readonly string[]): string {
    const left = leftFolders.length === 0 ? String.empty
      : `TeamRun had moved some of your files aside. They may still be in the ${leftFolders.length === 1 ? "folder" : "folders"} `
        + `${Resources.formatNames(leftFolders.map(t => `“${t}”`))}.`;
    return [Resources.unusedCheckpointsDeleted, Resources.formatNotPutBack(notPutBack), left].filter(t => t !== String.empty).join(" ");
  }

  private static formatOtherVersions(paths: readonly string[]): string {
    const names = Resources.formatNotPutBackFiles(paths);
    return paths.length === 1 ? `Another version of ${names} is` : `Other versions of ${names} are`;
  }

  private static formatLeftInPlace(paths: readonly string[], names: string): string {
    const [saved, subject] = paths.length === 1 ? ["it", "it"] : ["them", "they"];
    return `TeamRun left ${names} in place while it was putting files back. Another app may have saved ${saved}, or ${subject} may be incomplete.`;
  }

  private static formatNotPutBackFiles(paths: readonly string[]): string {
    if (paths.length === 0)
      return "some files";
    const more = paths.length - Resources.unusedNamedFiles;
    const first = paths.slice(0, Resources.unusedNamedFiles);
    return more > 0 ? `${first.join(Resources.unusedNamesSeparator)} and ${more} more ${more === 1 ? "file" : "files"}` : Resources.formatNames(first);
  }

  public static formatSentenceStart(text: string): string {
    return `${text.slice(0, 1).toUpperCase()}${text.slice(1)}`;
  }

  public static formatUnusedMoveTitle(files: number): string {
    return `Move ${Resources.formatUnusedFiles(files)} to the ${Resources.trashName}?`;
  }

  public static formatUnusedMoveText(files: number, size: string): string {
    const isOne = files === 1;
    return `${Resources.formatUnusedFiles(files)}, ${size}, ${isOne ? "goes" : "go"} to the ${Resources.trashName}, where you can put ${isOne ? "it" : "them"} back. `
      + `${isOne ? "It" : "They"} may be all that is left of a chat.`;
  }

  public static formatScratchItems(count: number): string {
    return count === 1 ? "1 item" : `${count} items`;
  }

  public static formatScratchSize(bytes: number, isCounting: boolean): string {
    return isCounting ? `${Resources.formatFileSize(bytes)} so far` : Resources.formatFileSize(bytes);
  }

  public static formatScratchSummary(count: number, size: string): string {
    return `${Resources.formatScratchItems(count)}, ${size}`;
  }

  public static formatScratchChoice(chosen: number, count: number, size: string, total: string): string {
    return `${chosen} of ${Resources.formatScratchItems(count)}, ${size} of ${total}`;
  }

  public static formatScratchFolderLine(count: number, bytes: number | null): string {
    if (count === 0)
      return Resources.scratchEmptyShort;
    return Object.isNull(bytes) ? `Counting ${Resources.formatScratchItems(count)}…` : `${Resources.formatFileSize(bytes)} in ${Resources.formatScratchItems(count)}`;
  }

  public static formatScratchTotal(size: string, chats: number): string {
    return `${size} in ${Resources.formatScratchChats(chats)}`;
  }

  public static formatScratchToday(time: string): string {
    return `${Resources.scratchTodayLabel}, ${time}`;
  }

  public static formatScratchRunning(teammate: string): string {
    return `${teammate} is replying in this chat and may be using these files. You can clean the folder once the reply ends.`;
  }

  public static formatShortPath(path: string): string {
    const separator = path.startsWith(Resources.slash) ? Resources.slash : Resources.backslash;
    const end = [Resources.shortPathStart, ...path.split(separator).slice(-Resources.shortPathNames)].join(separator);
    return end.length < path.length ? end : path;
  }

  public static formatScratchShortcut(path: string, kind: LinkTargetKind): string {
    const shortcut = `Shortcut to ${Resources.formatShortPath(path)}`;
    return kind === LinkTargetKind.Gone ? `${shortcut}, which isn't there any more.`
      : `${shortcut}. Moving it leaves that ${Resources.scratchShortcutKinds[kind]} alone.`;
  }

  public static formatScratchMove(count: number): string {
    return count === 0 ? `Move to ${Resources.trashName}…` : `Move ${Resources.formatScratchItems(count)} to ${Resources.trashName}…`;
  }

  public static formatScratchMoveTitle(count: number): string {
    return `Move ${Resources.formatScratchItems(count)} to the ${Resources.trashName}?`;
  }

  public static formatScratchMoveText(names: readonly string[], size: string | null): string {
    const what = names.length > Resources.scratchNamedLimit ? Resources.formatScratchItems(names.length) : new Intl.ListFormat("en-US").format(names);
    const isOne = names.length === 1;
    return `${what}${Object.isNull(size) ? "" : `, ${size},`} ${isOne ? "goes" : "go"} to the ${Resources.trashName}, where you can put ${isOne ? "it" : "them"} back. `
      + `${isOne ? "Its" : "Their"} space comes free once you empty the ${Resources.trashName}.`;
  }

  public static formatScratchMoveAllText(count: number, size: string | null): string {
    const isOne = count === 1;
    return `${isOne ? "The only item" : `All ${count} items`}${Object.isNull(size) ? "" : `, ${size},`} ${isOne ? "goes" : "go"} to the ${Resources.trashName}, where you can put `
      + `${isOne ? "it" : "them"} back. ${isOne ? "Its" : "Their"} space comes free once you empty the ${Resources.trashName}. `
      + "The chat and its messages stay, but pictures its replies show from this folder no longer appear.";
  }

  public static formatScratchRefused(refused: number, count: number): string {
    return `${refused} of ${Resources.formatScratchItems(count)} couldn't be moved to the ${Resources.trashName} and ${refused === 1 ? "is" : "are"} still here. Nothing was deleted.`;
  }

  public static formatScratchChats(count: number): string {
    return count === 1 ? "1 chat" : `${count} chats`;
  }

  public static formatScratchPlan(count: number, size: string): string {
    return `These rules would move ${size} from ${Resources.formatScratchChats(count)} to the ${Resources.trashName}. A chat whose reply is running is never cleaned.`;
  }

  public static formatScratchPlanTitle(count: number): string {
    return `Clean ${count === 1 ? "1 scratch folder" : `${count} scratch folders`}?`;
  }

  public static formatScratchPlanQuestion(count: number, size: string): string {
    return `Everything in the scratch ${count === 1 ? "folder" : "folders"} of ${Resources.formatScratchChats(count)}, ${size}, goes to the ${Resources.trashName}, where you can put it back. `
      + `Its space comes free once you empty the ${Resources.trashName}. The chats and their messages stay, but pictures their replies show from there no longer appear.`;
  }

  public static formatScratchPlanDone(count: number, size: string): string {
    return `Moved ${size} from ${Resources.formatScratchChats(count)} to the ${Resources.trashName}.`;
  }

  public static formatScratchPlanKept(cleaned: number, count: number): string {
    return `Cleaned ${cleaned} of ${Resources.formatScratchChats(count)}. The rest were in use, or the ${Resources.trashName} didn't take their files. Nothing was deleted.`;
  }

  public static formatScratchMoved(count: number): string {
    return `Moved ${Resources.formatScratchItems(count)} to the ${Resources.trashName}.`;
  }

  public static formatDailyBackup(time: string, size: string): string {
    return `Last backup: ${time}, ${size}.`;
  }

  public static formatKeptBackups(count: number, size: string, isStopped: boolean): string {
    if (isStopped)
      return `They take ${size}.`;
    return count === 1 ? `The older backup takes ${size}.` : `The ${count} older backups take ${size}.`;
  }

  public static formatLetBackupsGoTitle(count: number): string {
    return count === 1 ? "Let this backup go?" : `Let these ${count} backups go?`;
  }

  public static formatLetBackupsGoText(times: readonly string[], separator: string): string {
    if (times.length === 1)
      return `The backup from ${times.join(String.empty)} has saved data that is missing now. Deleting it deletes that data for good.`;
    const named = `${times.slice(0, -1).join(separator)} and ${times.slice(-1).join(String.empty)}`;
    return `The backups from ${named} have saved data that is missing now. Deleting them deletes that data for good.`;
  }

  public static formatLetBackupsGoLabel(count: number): string {
    return count === 1 ? "Delete the backup" : `Delete ${count} backups`;
  }

  public static formatFileSize(bytes: number): string {
    const kilobyte = 1024;
    if (bytes < kilobyte)
      return `${bytes} B`;
    if (bytes >= kilobyte ** 3)
      return `${Math.round(bytes / kilobyte ** 3 * 10) / 10} GB`;
    const isKilobytes = bytes < kilobyte * kilobyte;
    const value = bytes / (isKilobytes ? kilobyte : kilobyte * kilobyte);
    return `${value >= 10 ? Math.round(value) : Math.round(value * 10) / 10} ${isKilobytes ? "KB" : "MB"}`;
  }

  public static formatImageLoadFailed(name: string): string {
    return `${name} could not be loaded.`;
  }

  public static formatImageOutside(name: string): string {
    return `${name} isn't shown: it's outside this chat's folders.`;
  }

  public static formatImageDescribed(alt: string): string {
    return `The picture's description: ${alt}`;
  }

  public static formatScratchFolder(dataFolder: string, chatId: string): string {
    const separator = dataFolder.includes(Resources.backslash) ? Resources.backslash : Resources.slash;
    return [dataFolder, ProtocolResources.scratchDirectoryName, chatId].join(separator);
  }

  public static formatImageLoadFailedAt(name: string, paths: readonly string[]): string {
    return `${name} could not be loaded; TeamRun looked for it at ${Resources.pathListOf(paths)}.`;
  }

  public static formatProfileFolderNotShown(reason: string): string {
    return `TeamRun couldn't show the profile folder. ${reason}`;
  }

  public static formatShowInFolderFailed(name: string): string {
    return `${name} could not be shown in its folder.`;
  }

  public static formatLinkedFileFailed(name: string): string {
    return `${name} could not be opened or shown in its folder; it may have been moved or deleted.`;
  }

  public static formatLinkedFileFailedAt(name: string, paths: readonly string[]): string {
    return `${name} could not be opened or shown in its folder; TeamRun looked for it at ${Resources.pathListOf(paths)}.`;
  }

  private static pathListOf(paths: readonly string[]): string {
    const quoted = paths.map(t => `"${t}"`);
    return quoted.length === 1 ? quoted.join(String.empty) : `${quoted.slice(0, -1).join(", ")} and ${quoted.slice(-1).join(String.empty)}`;
  }

  public static formatLinkedFileRefused(name: string): string {
    return `${name} wasn't opened: a reply's link opens a file in the chat's folder, or elsewhere on this computer by its full path.`;
  }

  public static formatAttachmentGone(name: string): string {
    return `${name} is no longer in TeamRun's data folder.`;
  }

  public static formatDraftFilesMissing(names: readonly string[]): string {
    return `These files of the unsent message are gone: ${names.join(", ")}.`;
  }

  public static formatTeammateError(name: string, error: string): string {
    return `@${name}: ${error}`;
  }

  public static formatAcpAgentActionTitle(action: ChatAction.AddAcpAgent | ChatAction.RemoveAcpAgent, name: string): string {
    return action === ChatAction.AddAcpAgent ? `Couldn't add ${name}` : `Couldn't remove ${name}`;
  }

  public static formatProviderActionTitle(action: ProviderAction, name: string | null): string {
    return Object.isNull(name) ? Resources.chatActionTitles[action] : Resources.providerActionTitles[action](name);
  }

  public static formatLocalProvider(label: string): string {
    return `${label}${Resources.titleSeparator}${Resources.thisComputerLabel}`;
  }

  public static formatMention(name: string): string {
    return `${ProtocolResources.mentionMarker}${name}`;
  }

  public static formatProviderChoice(kind: string, label: string): string {
    return kind === label ? kind : `${kind}${Resources.titleSeparator}${label}`;
  }

  public static formatEditingNote(files: number): string {
    return files === 0 ? Resources.editingWaitingNote : `${Resources.editingWaitingNote}${Resources.titleSeparator}${Resources.editingFilesNote}`;
  }

  public static formatDeliverHint(label: string, shortcut: string): string {
    return `${label} (${shortcut})`;
  }

  public static formatRemoveAttachment(name: string): string {
    return `${Resources.removeAttachmentLabel}: ${name}`;
  }

  public static formatQuestionsAsked(name: string): string {
    return `${name} asks you`;
  }

  public static formatReplied(name: string): string {
    return `${name} replied`;
  }

  public static formatAsks(name: string, title: string): string {
    return `${name} asks: ${title}`;
  }

  public static formatQuestionsAnswered(name: string): string {
    return `You answered ${name}`;
  }

  public static formatQuestionsSkipped(name: string): string {
    return `You skipped ${name}'s questions`;
  }

  public static formatQuestionsWithdrawn(name: string): string {
    return `${name}'s questions were withdrawn`;
  }

  public static formatChatPermissions(mode: string): string {
    return `${Resources.chatPermissionsLabel}: ${mode}`;
  }

  public static formatReplyGoesOnIn(mode: string): string {
    return `This reply goes on in ${mode}.`;
  }

  public static formatStopAndGoOn(mode: string): string {
    return `Stop this reply and go on in ${mode}`;
  }

  public static formatChatPermissionsOf(provider: string): string {
    return `${Resources.chatPermissionsLabel}${Resources.titleSeparator}${provider}`;
  }

  public static formatOwnDefaultMode(name: string): string {
    return `${name}'s default`;
  }

  public static formatChangeDefaultMode(name: string): string {
    return `Change ${name}'s default…`;
  }

  public static formatPicker(summary: string): string {
    return `${Resources.pickerLabel}: ${summary}`;
  }

  public static formatPermissionsAndPicker(mode: string, summary: string): string {
    return `${Resources.permissionsAndPickerLabel}: ${mode}, ${summary}`;
  }

  public static formatSettingsFromSustain(provider: string): string {
    return `While it works on ${provider}, the model and effort come from its Sustain list.`;
  }

  public static formatAppliesInChat(name: string): string {
    return `Applies to ${Resources.formatMention(name)} in this chat.`;
  }

  public static formatMakeDefault(name: string): string {
    return `Make it ${Resources.formatMention(name)}'s default`;
  }

  public static formatModelUnavailable(model: string, reason: string): string {
    return `${model}${Resources.titleSeparator}${reason}`;
  }

  public static formatEditTeammate(name: string): string {
    return `Edit ${name}…`;
  }

  public static formatDefaultModel(model: string | null): string {
    return Object.isNull(model) ? Resources.providerDefaultModel : `${Resources.providerDefaultModel}${Resources.titleSeparator}${model}`;
  }

  public static formatProviderDefault(kind: string, model: string | null): string {
    return Object.isNull(model) ? `${kind}'s default` : `${kind}'s default${Resources.titleSeparator}${model}`;
  }

  public static formatUnavailable(name: string): string {
    return `${name} (unavailable)`;
  }

  public static formatProviderDisabled(name: string): string {
    return `${name} (provider disabled)`;
  }

  public static formatDisabledProviderOption(label: string): string {
    return `${label} (disabled)`;
  }

  public static formatContextWindowBounds(minimum: string | null, maximum: string | null): string {
    if (Object.isNull(minimum) && Object.isNull(maximum))
      return "Type any size, with K or M after it; the provider decides what it takes.";
    if (Object.isNull(maximum))
      return `Type a size of ${minimum} or more, with K or M after it.`;
    if (Object.isNull(minimum))
      return `Type a size up to ${maximum}, with K or M after it.`;
    return `Type a size from ${minimum} to ${maximum}, with K or M after it.`;
  }

  public static formatContextWindowSummary(size: string, window: string | null): string {
    return Object.isNull(window) ? `The chat is summarized as it nears ${size}; the model's window stays the same.`
      : `The chat is summarized as it nears ${size} of the model's ${window} window, which stays the same.`;
  }

  public static formatDefaultContextWindow(window: string): string {
    return `Default (${window})`;
  }

  public static formatDefaultContextWindowSummary(window: string | null): string {
    return Object.isNull(window) ? "The chat is summarized as it nears the model's window." : `The chat is summarized as it nears the model's ${window} window.`;
  }

  public static formatChatOwnChoice(title: string, choice: string): string {
    return `The chat “${title}” keeps its own choice: ${choice}.`;
  }

  public static formatMoreChatOwnChoices(count: number): string {
    return `${count} more chats keep their own choice.`;
  }

  public static formatEffortChoice(level: string): string {
    return `${level} effort`;
  }

  public static formatSpeedChoice(speed: string): string {
    return `${speed} speed`;
  }

  public static formatUnlisted(value: string): string {
    return `${value} (not offered right now)`;
  }

  public static formatUnlistedModel(model: string): string {
    return Resources.formatUnlisted(ProviderModel.nameOf(model));
  }

  public static formatUnrestrictedModeTitle(mode: string): string {
    return `Use ${mode}?`;
  }

  public static formatAutomationSwitch(name: string): string {
    return `${name} is on`;
  }

  public static formatDeleteAutomation(name: string): string {
    return `Delete “${name}”? A run that still works stops. Its chats stay.`;
  }

  public static formatAutomationSectionId(section: string): string {
    return `nol-teamrun-automations-${section}`;
  }

  public static formatAutomationMenu(name: string): string {
    return `More for ${name}`;
  }

  public static formatOpenAutomationChat(title: string): string {
    return `Open chat “${title}”`;
  }

  public static formatAutomationWatch(event: AutomationEventKind, isOnlyMine: boolean, repository: string): string {
    return `${(isOnlyMine ? Resources.automationOwnEventLabels : Resources.automationEventLabels)[event]} in ${repository}`;
  }

  public static formatAutomationWhen(event: AutomationEventKind, isOnlyMine: boolean, repository: string): string {
    const words = Resources.formatAutomationWatch(event, isOnlyMine, repository);
    return `${words.charAt(0).toLowerCase()}${words.slice(1)}`;
  }

  public static formatAutomationEvery(time: AutomationTime, formatTime: (at: number) => string, formatDate: (at: number) => string): string {
    if (!Object.isNull(time.hours))
      return time.hours === 1 ? "hour" : `${String(time.hours)} hours`;
    const at = Date.parse(`${time.date ?? "2000-01-01"}T${String(time.time)}`);
    if (!Object.isNull(time.date))
      return formatDate(at);
    const names = Resources.automationWeek.filter(t => time.days.includes(t)).map(t => Resources.automationDayFullNames[t]);
    const days = time.repeat === AutomationRepeat.Daily || names.length === Resources.automationWeek.length ? "day"
      : time.days.join() === Resources.automationWorkDays.join() ? "weekday"
      : names.length === 1 ? names.join() : `${names.slice(0, -1).join(", ")} and ${names.slice(-1).join()}`;
    return `${days} at ${formatTime(at)}`;
  }

  public static formatAutomationOwnMode(teammate: string, mode: string | null): string {
    return Object.isNull(mode) ? `As ${teammate} has now` : `${mode}, as ${teammate} has now`;
  }

  public static formatAutomationNext(next: string): string {
    return `Next: ${next}. If TeamRun is closed or the computer sleeps, it runs once when you are back.`;
  }

  public static formatAutomationTime(time: AutomationTime, formatTime: (at: number) => string, formatDate: (at: number) => string): string {
    if (!Object.isNull(time.hours))
      return time.hours === 1 ? "Every hour" : `Every ${String(time.hours)} hours`;
    const at = Date.parse(`${time.date ?? "2000-01-01"}T${String(time.time)}`);
    if (!Object.isNull(time.date))
      return `Once, ${formatDate(at)}`;
    const days = time.repeat === AutomationRepeat.Daily || time.days.length === Resources.automationWeek.length ? "Every day"
      : time.days.join() === Resources.automationWorkDays.join() ? "Weekdays"
      : time.days.length === 1 ? `${time.days.map(t => Resources.automationDayFullNames[t]).join()}s`
      : Resources.automationWeek.filter(t => time.days.includes(t)).map(t => Resources.automationDayNames[t]).join(", ");
    return `${days} at ${formatTime(at)}`;
  }

  public static formatAutomationNextTime(next: string): string {
    return `Next: ${next}`;
  }

  public static formatAutomationDetails(parts: readonly (string | null)[]): string {
    return parts.filter(t => !String.isNullOrEmpty(t)).join(" · ");
  }

  public static formatAutomationRun(run: AutomationRun, now: number): string {
    const reason = Object.isNull(run.reason) ? null : `${run.reason.charAt(0).toUpperCase()}${run.reason.slice(1)}`;
    const worked = Resources.formatDuration(Resources.workedOf(run, now));
    switch (run.state) {
      case AutomationRunState.Working:
        return Resources.formatAutomationDetails([reason ?? Resources.automationOnTimeLabel, `Working, ${worked}`]);
      case AutomationRunState.WaitsForPerson:
        return Resources.formatAutomationDetails([Resources.automationWaitsLabel, reason ?? Resources.automationOnTimeLabel]);
      case AutomationRunState.Done:
        return Resources.formatAutomationDetails([reason ?? Resources.automationOnTimeLabel, `${run.state} in ${worked}`]);
      case AutomationRunState.Skipped:
      case AutomationRunState.Missed:
        return reason ?? run.state;
      case AutomationRunState.Failed:
        return Object.isNull(reason) ? run.state : `${run.state}: ${reason}`;
      default:
        return Resources.formatAutomationDetails([reason, run.state]);
    }
  }

  public static formatAutomationLast(run: AutomationRun, at: string, now: number): string {
    switch (run.state) {
      case AutomationRunState.Working:
        return `Working, ${Resources.formatDuration(Resources.workedOf(run, now))}`;
      case AutomationRunState.WaitsForPerson:
        return Resources.automationWaitsLabel;
      default:
        return `${run.state} ${at}`;
    }
  }

  public static formatAutomationWithoutModes(provider: string): string {
    return `${provider} has no permission modes. The teammate may change files and run commands without asking, also while you are away.`;
  }

  public static formatAutomationMessageId(field: string): string {
    return `nol-teamrun-automation-${field.toLowerCase()}-message`;
  }

  public static formatUnrestrictedModeText(provider: string, description: string | null): string {
    const warning = `${provider} won't ask you before it acts, and its own restrictions are off. Choose it only for work you'd let it do unattended.`;
    return Object.isNull(description) ? warning : `${description} ${warning}`;
  }

  public static formatUseMode(mode: string): string {
    return `Use ${mode}`;
  }

  public static formatArchiveTitle(title: string): string {
    return `Archive “${title}”?`;
  }

  public static formatArchived(title: string): string {
    return `Archived “${title}”`;
  }

  public static formatArchiveReturn(senderName: string): string {
    return `Back from the archive: ${senderName} sent a message here`;
  }

  public static formatUnreadChat(title: string): string {
    return `${title}, new reply`;
  }

  public static formatArchivedChats(count: number, hasNews: boolean): string {
    return `${Resources.archivedChatsTitle}, ${count}${hasNews ? ", new reply" : String.empty}`;
  }

  public static formatDaysAgo(days: number): string {
    return Resources.relativeTime.format(-days, "day");
  }

  public static formatArchivedDetail(detail: string): string {
    return [Resources.archivedLabel, detail].filter(t => !String.isNullOrWhitespace(t)).join(Resources.titleSeparator);
  }

  public static formatArchiveWork(work: ChatWork, reminder: string | null): string {
    const others = [
      ...work.repliers.length === 0 ? [] : [`${Resources.formatNames(work.repliers)} ${work.repliers.length === 1 ? "is" : "are"} still replying`],
      ...work.askers.length === 0 ? [] : [`${Resources.formatNames(work.askers)} ${work.askers.length === 1 ? "waits" : "wait"} for your answer`],
      ...work.taskCount === 0 ? [] : [`${Resources.formatCount(work.taskCount, "background task is", "background tasks are")} running`]
    ];
    const facts = [...others, ...Object.isNull(reminder) ? [] : [`${others.length === 0 ? "A" : "a"} reminder is set for ${reminder}`]];
    const isWorking = work.repliers.length > 0 || work.taskCount > 0;
    const returns = [...isWorking ? ["a teammate needs you"] : [], ...Object.isNull(reminder) ? [] : ["the reminder is due"]];
    return [
      `${facts.length < 2 ? facts.join(String.empty) : `${facts.slice(0, -1).join(", ")}, and ${facts.slice(-1).join(String.empty)}`}.`,
      ...isWorking ? ["The work goes on, and Archived chats shows when a reply ends."] : [],
      ...work.askers.length === 0 ? [] : ["The question stays open in the chat."],
      ...returns.length === 0 ? [] : [`The chat comes back when ${returns.join(" or ")}.`]
    ].join(" ");
  }

  public static formatDeleteText(title: string): string {
    return `"${title}" and its messages are removed. This cannot be undone.`;
  }

  public static formatDeleteWithFilesText(title: string, count: number): string {
    return `"${title}", its messages and the ${Resources.formatFileCount(count)} it holds are removed. This cannot be undone. `
      + "To keep the chat and its files, move it to a folder instead.";
  }

  public static formatReplaceFolderText(attached: string, chosen: string): string {
    return `From the next turn, this chat's teammates work in "${chosen}" instead of "${attached}". No files are copied, moved or changed.`;
  }

  public static formatDetachFolderText(attached: string): string {
    return `From the next turn, this chat's teammates work in the chat's default folder instead of "${attached}". Nothing in "${attached}" is deleted.`;
  }

  public static formatRemoveFolderText(folder: string): string {
    return `From the next turn, "${folder}" is no longer one of the folders this chat's teammates work in. Nothing in it is deleted.`;
  }

  public static formatExtraFoldersLabel(count: number, missing: number): string {
    const folders = count === 1 ? "1 extra folder" : `${count} extra folders`;
    return missing === 0 ? folders : `${folders}, ${missing} missing`;
  }

  public static formatExtraFoldersShort(count: number): string {
    return `+${count}`;
  }

  public static formatExtraFoldersTooltip(label: string, names: readonly string[]): string {
    return `${label}: ${names.join(", ")}`;
  }

  public static formatFolderLine(folder: string, missing: boolean): string {
    return missing ? `${folder} (missing)` : folder;
  }

  public static formatHomePath(path: string, home: string | null): string {
    if (Object.isNull(home) || !path.startsWith(home))
      return path;
    const rest = path.slice(home.length);
    return rest.length === 0 || Resources.folderSeparator.test(rest.charAt(0)) ? `${ProtocolResources.mentionTilde}${rest}` : path;
  }

  public static formatRemoveFolderLabel(folder: string): string {
    return `Remove ${folder}`;
  }

  public static formatExtraFoldersRefused(provider: string, reason: string): string {
    return `${provider} doesn't get extra folders: ${reason}.`;
  }

  public static formatAttachedFolderNote(folder: string): string {
    return `Works in the attached folder ${folder}`;
  }

  public static formatAttachedFolderKept(folder: string): string {
    return `The folder attached to it, "${folder}", and its files stay as they are.`;
  }

  public static formatMoveText(count: number, project: string): string {
    return `The ${Resources.formatFileCount(count)} this chat holds ${count === 1 ? "is" : "are"} copied to "${project}", and the chat goes on there. Its own Git history isn't copied.`;
  }

  public static formatFileCount(count: number): string {
    return count === 1 ? "1 file" : `${count} files`;
  }

  public static formatOwnMcpServersAnd(servers: string, note: string): string {
    return `${servers} and ${note}`;
  }

  public static formatOwnMcpServersWithNote(summary: string, note: string): string {
    return `${summary}; ${note}`;
  }

  public static formatServerCount(count: number): string {
    return count === 1 ? "1 server" : `${count} servers`;
  }

  public static formatForgetText(name: string, checkpoints: number | null = null): string {
    const removed = `"${name}" and every chat under it are removed from TeamRun.`;
    const kept = "The folder itself stays.";
    if (checkpoints === 0)
      return `${removed} ${kept}`;
    const named = Object.isNull(checkpoints) ? "any checkpoints it has, the saved states"
      : checkpoints === 1 ? "its checkpoint, the saved state" : `its ${checkpoints} checkpoints, the saved states`;
    return `${removed} TeamRun then deletes ${named} of its files that a rewind can put back. If that fails, it tries again at each start, and Settings shows `
      + `what is left under “${Resources.unusedFilesTitle}”. ${kept}`;
  }

  public static formatShowMore(count: number): string {
    return `Show ${count} more`;
  }

  public static formatProjectFolderMissing(rootPath: string): string {
    return `The folder is missing or didn't answer: ${rootPath}`;
  }

  public static formatRowMoved(label: string, position: number, count: number): string {
    return `Moved ${label} to position ${position} of ${count}`;
  }

  public static formatRowMovedInto(label: string, parent: string): string {
    return `Moved ${label} into ${parent}`;
  }

  public static formatRowMoveRefused(label: string, isUp: boolean): string {
    return isUp ? `${label} is first, so it can't move up` : `${label} is last, so it can't move down`;
  }

  public static formatChosenWindow(size: string): string {
    return `${size} context window`;
  }

  public static formatProvenance(kind: string | null, model: string | null, effort: string | null, window: string | null = null): string {
    return [kind, model, effort, window].filter(t => !Object.isNull(t)).join(Resources.titleSeparator);
  }

  public static formatContextGauge(percent: number): string {
    return `Context ${percent}%`;
  }

  public static formatContextHint(gauge: string, detail: string): string {
    return `${gauge}. ${detail}`;
  }

  public static formatContextDetail(teammate: string, used: string, window: string): string {
    return `${teammate}'s session holds ${used} of ${window} tokens.`;
  }

  public static formatCompactsAt(percent: number): string {
    return `It compacts at ${percent}%.`;
  }

  public static formatTokensIn(count: string): string {
    return `${count} tokens in`;
  }

  public static formatTokensOut(count: string): string {
    return `${count} tokens out`;
  }

  public static formatShortTokensIn(count: string): string {
    return `${count} in`;
  }

  public static formatShortTokensOut(count: string): string {
    return `${count} out`;
  }

  public static formatShortContext(percent: number): string {
    return `${percent}% context`;
  }

  public static formatContextShare(percent: number, window: string): string {
    return `${percent}% of ${window} tokens`;
  }

  public static formatShowStats(label: string): string {
    return `Stats: ${label}`;
  }

  public static formatCost(amount: string): string {
    return `$${amount}`;
  }

  public static formatPlanWindow(label: string, figure: string, reset: string | null): string {
    return Object.isNull(reset) ? `${label}: ${figure}` : `${label}: ${figure}, ${reset}`;
  }

  public static formatPlanShort(label: string, figure: string): string {
    return `${label} ${figure}`;
  }

  public static formatWhenLastRead(figure: string): string {
    return `${figure} when last read`;
  }

  public static formatPercentUsed(percent: number): string {
    return `${percent}% used`;
  }

  public static formatCountUsed(used: string, allowance: string, percent: number | null): string {
    return Object.isNull(percent) ? `${used} of ${allowance} used` : `${used} of ${allowance} used (${percent}%)`;
  }

  public static formatShortPercent(percent: number): string {
    return `${percent}%`;
  }

  public static formatShortCount(used: string, allowance: string, percent: number | null): string {
    return Object.isNull(percent) ? `${used}/${allowance}` : `${used}/${allowance} (${percent}%)`;
  }

  public static formatShortLeft(percent: number): string {
    return `${percent}% left`;
  }

  public static formatShortCountLeft(left: string, allowance: string): string {
    return `${left} of ${allowance} left`;
  }

  public static formatNoLimits(kind: string): string {
    return `${kind} reports no limits`;
  }

  public static formatBalanceLeft(balance: string): string {
    return `${balance} left`;
  }

  public static formatTomorrow(time: string): string {
    return `Tomorrow, ${time}`;
  }

  public static formatDayAndTime(day: string, time: string): string {
    return `${day}, ${time}`;
  }

  public static formatReminderDue(name: string, time: string, repeats: boolean): string {
    return `${name} · ${time}${repeats ? ", repeats" : ""}`;
  }

  public static formatRepeat(count: number, unit: string): string {
    return `${Resources.reminderRepeats} every ${count === 1 ? unit : `${count} ${unit}s`}`;
  }

  public static formatCancelReminder(text: string): string {
    return `${Resources.cancelLabel}: ${text.slice(0, Resources.taskTitleLength)}`;
  }

  public static formatWeekdayTimePattern(time: string): string {
    return `${Resources.shortWeekdayToken} ${time}`;
  }

  public static formatSignInUnfinished(command: string | null): string {
    return Object.isNull(command) ? Resources.signInUnfinished : `Sign-in didn't finish: the terminal closed before ${command} ended.`;
  }

  public static formatBackAt(time: string): string {
    return `back at ${time}`;
  }

  public static formatBackOn(day: string): string {
    return `back ${day}`;
  }

  public static formatPartUsedUp(limit: string): string {
    return `${limit} ${Resources.usedUpStateLabel}`;
  }

  public static formatPoolLimit(pool: string, limit: string): string {
    return `${pool} ${limit.toLowerCase()}`;
  }

  public static formatPoolLine(pool: string, line: string): string {
    return `${pool}: ${line}`;
  }

  public static formatLimitUsedUp(limit: string): string {
    return `${limit} limit used up`;
  }

  public static formatWasUsedUp(time: string): string {
    return `Was used up until ${time}`;
  }

  public static formatUsedUpTurn(provider: string, state: string): string {
    return `${provider}: ${state.charAt(0).toLowerCase()}${state.slice(1)}.`;
  }

  public static formatProviderInUse(provider: string): string {
    return `${provider}, in use`;
  }

  public static formatProviderLine(provider: string, state: string): string {
    return `${provider}: ${state}.`;
  }

  public static formatResets(time: string): string {
    return `resets ${time}`;
  }

  public static formatSentences(parts: readonly string[]): string {
    return parts.map(t => `${t}.`).join(" ");
  }

  public static formatRewindRemoved(replies: number): string {
    if (replies === 0)
      return Resources.rewindRemovedText;
    return `This removes this message and everything after it, including ${replies === 1 ? "1 reply" : Resources.formatReplyCount(replies)}.`;
  }

  public static formatRewindRemovedFromThere(replies: number): string {
    const included = replies === 0 ? String.empty : `, including ${replies === 1 ? "1 reply" : Resources.formatReplyCount(replies)}`;
    return `This removes everything from there on${included}.`;
  }

  public static formatReplyCount(count: number): string {
    return `${count} replies`;
  }

  public static formatReportedShare(reported: number, total: number): string {
    return ` from ${reported} of ${total} replies`;
  }

  public static formatWorkedFor(duration: string): string {
    return `Worked for ${duration}`;
  }

  public static formatWorkingFor(duration: string): string {
    return `${Resources.workingLabel} for ${duration}`;
  }

  public static formatThinkingFor(duration: string): string {
    return `${Resources.thinkingLabel} ${duration}`;
  }

  public static formatSavingCheckpointFor(duration: string): string {
    return `${Resources.savingCheckpointLabel} ${duration}`;
  }

  public static formatRetrying(attempt: number, maximum: number, reason: string): string {
    return `Retrying (${attempt} of ${maximum})… ${reason}`;
  }

  public static formatCompactingFor(duration: string): string {
    return `${Resources.compactingLabel} ${duration}`;
  }

  public static formatUsedTool(tool: string): string {
    return `Used ${tool}`;
  }

  public static formatCommandCount(count: number): string {
    return count === 1 ? "ran 1 command" : `ran ${count} commands`;
  }

  public static formatAddCount(count: number): string {
    return count === 1 ? "added 1 file" : `added ${count} files`;
  }

  public static formatEditCount(count: number): string {
    return count === 1 ? "edited 1 file" : `edited ${count} files`;
  }

  public static formatMoveCount(count: number): string {
    return count === 1 ? "moved 1 file" : `moved ${count} files`;
  }

  public static formatDeleteCount(count: number): string {
    return count === 1 ? "deleted 1 file" : `deleted ${count} files`;
  }

  public static formatReadCount(count: number): string {
    return count === 1 ? "read 1 file" : `read ${count} files`;
  }

  public static formatSearchCount(count: number): string {
    return count === 1 ? "searched once" : `searched ${count} times`;
  }

  public static formatThoughtCount(count: number): string {
    return count === 1 ? "thought once" : `thought ${count} times`;
  }

  public static formatSubAgentTitle(type: string | null, description: string): string {
    return Object.isNull(type) || type === description ? description : `${type}${Resources.titleSeparator}${description}`;
  }

  public static formatToolUseCount(count: number): string {
    return count === 1 ? "1 tool use" : `${count} tool uses`;
  }

  public static formatTokenCount(count: string): string {
    return `${count} tokens`;
  }

  public static formatToolCount(count: number): string {
    return count === 1 ? "1 tool" : `${count} tools`;
  }

  public static formatCompactTokens(count: number): string {
    return Resources.formatTokenCount(count.toLocaleString(Resources.usageNumberLocale, Resources.compactCountFormat).toLowerCase());
  }

  public static formatRunningSubAgents(count: number): string {
    return `${count} running`;
  }

  public static formatStepSelector(step: number): string {
    return `li[data-step="${step}"]`;
  }

  public static formatGroupButtonSelector(sequence: number): string {
    return `[data-nol-row="${sequence}"] :is(.activity-toggle, .work-open)`;
  }

  public static formatRequestButtonSelector(sequence: number): string {
    return `[data-nol-row="${sequence}"] nol-teamrun-request-line .nol-teamrun-answer-toggle`;
  }

  public static formatListedStepSelector(step: number): string {
    return `nol-teamrun-activity-block:not(${Resources.liveStepCardSelector}) .call[data-step="${step}"]`;
  }

  public static formatRunNoteSelector(step: number): string {
    return `.run-note[data-step="${step}"]`;
  }

  public static formatSubAgentStepSelector(messageId: string, step: number | null): string {
    return `[data-message-id="${CSS.escape(messageId)}"] ${Resources.subAgentStepSelector}[data-step="${step}"]`;
  }

  public static formatSubAgentAsks(name: string): string {
    return `${name} asks`;
  }

  public static formatTeammateSubAgentAsks(teammate: string, description: string, mode: string, cappedFrom: string | null): string {
    const asks = `${teammate}, a sub-agent working on ${description}, asks`;
    return Object.isNull(cappedFrom) ? `${asks} in ${mode}.` : `${asks}. Capped at ${mode}, below its own mode, ${cappedFrom}.`;
  }

  public static formatSubAgentModeNote(mode: string, cappedFrom: string | null): string {
    return Object.isNull(cappedFrom) ? mode : `Capped at ${mode}, below its own ${cappedFrom}`;
  }

  public static formatOtherStepCount(count: number, alone: boolean): string {
    if (alone)
      return Resources.formatSteps(count);
    return count === 1 ? "1 more step" : `${count} more steps`;
  }

  public static formatActivitySummary(parts: readonly string[]): string {
    const joined = parts.join(", ");
    return joined.charAt(0).toUpperCase() + joined.slice(1);
  }

  public static formatRunningTasks(count: number): string {
    return `${Resources.formatTaskCount(count)} running`;
  }

  public static formatTaskCount(count: number): string {
    return count === 1 ? "1 task" : `${count} tasks`;
  }

  public static formatRunningAgents(count: number): string {
    return count === 1 ? "1 agent running" : `${count} agents running`;
  }

  public static formatOpenPanel(title: string): string {
    return `Open ${title}`;
  }

  public static formatRunningWorkName(running: string, title: string): string {
    return `${running}, open ${title}`;
  }

  public static formatSteps(count: number): string {
    return count === 1 ? "1 step" : `${count} steps`;
  }

  public static formatDuration(milliseconds: number): string {
    const seconds = Math.max(1, Math.round(milliseconds / 1000));
    if (seconds < 60)
      return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60)
      return `${minutes}m ${seconds % 60}s`;
    return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  }

  public static formatShownFiles(messageId: string, at: string, said: string): string {
    return `${messageId} ${at} ${said}`;
  }

  public static formatWorkAccepted(checker: string): string {
    return `${checker} checked it, and you accepted it.`;
  }

  public static formatShowMoreFiles(count: number): string {
    return count === 1 ? "Show 1 more file" : `Show ${count} more files`;
  }

  public static formatRunSlot(key: number): string {
    return `run-${key}`;
  }

  public static formatErrorSlot(key: number): string {
    return `error-${key}`;
  }

  public static formatImageSlot(key: number): string {
    return `image-${key}`;
  }

  public static formatClippedSlot(key: number): string {
    return `clipped-${key}`;
  }

  public static formatPlanProgress(done: number, total: number): string {
    return `${done} of ${total}`;
  }

  public static formatPlanSlot(key: number): string {
    return `plan-${key}`;
  }

  public static formatSteerSlot(messageId: string): string {
    return `steer-${messageId}`;
  }

  public static formatRequestSlot(key: string): string {
    return `request-${key}`;
  }

  public static formatNoteSlot(messageId: string): string {
    return `note-${messageId}`;
  }

  public static formatUnsentSlot(sequence: number): string {
    return `unsent-${sequence}`;
  }

  public static formatUnsentMessage(names: readonly string[]): string {
    return Resources.formatSendStep(Resources.unsentMessageTitle, names);
  }

  public static formatSentSlot(sequence: number): string {
    return `sent-${sequence}`;
  }

  public static formatApprovalsSlot(key: number): string {
    return `approvals-${key}`;
  }

  public static installActionOf(installation: ProviderKindInstallation): string {
    return Object.isNull(installation.version) ? "Installing…" : "Updating…";
  }

  public static formatLiveStatus(subject: string, status: string): string {
    return `${subject}: ${status}`;
  }

  public static formatInstalling(installation: ProviderKindInstallation): string {
    if (installation.waits)
      return Resources.updateWaitsNote;
    return `${Resources.installActionOf(installation)} ${Resources.installProgressOf(installation)}`;
  }

  public static formatKindInstalling(kind: string, installation: ProviderKindInstallation): string {
    if (installation.waits)
      return Resources.formatKindWaits(kind);
    const action = Object.isNull(installation.version) ? "Installing" : "Updating";
    return `${action} ${kind}… ${Resources.installProgressOf(installation)}`;
  }

  public static formatAddInstalling(kind: string, installation: ProviderKindInstallation): string {
    if (!installation.cancellable)
      return `Installing ${kind}: setting up`;
    if (installation.total === 0)
      return `Installing ${kind}: starting`;
    const received = Math.floor(installation.received / Resources.megabyte);
    return `Installing ${kind}: downloading ${received} of ${Math.ceil(installation.total / Resources.megabyte)} MB`;
  }

  public static formatToolInstallFailed(kind: string): string {
    return `The install command ended without installing ${kind}. Choose Add to run it again.`;
  }

  public static formatUpdateTo(version: string): string {
    return `Update to ${version}`;
  }

  public static formatKindWaits(kind: string): string {
    return `Updating ${kind} once nothing uses it`;
  }

  public static formatUpdatedNote(version: string, date: string): string {
    return `Updated to ${version} on ${date}`;
  }

  public static formatVersionNote(version: string | null, updates: string | null): string | null {
    const known = Object.isNull(version) ? null : `Version ${version}`;
    return Object.isNull(known) || Object.isNull(updates) ? known ?? updates : `${known}${Resources.titleSeparator}${updates}`;
  }

  public static formatInstallsOn(date: string): string {
    return `on ${date}`;
  }

  public static formatKindUpdate(version: string, installs: string | null): string {
    return Object.isNull(installs) ? `version ${version} is available` : `version ${version} installs itself ${installs}`;
  }

  public static formatKindInstalledNote(version: string | null): string {
    return Object.isNull(version) ? Resources.kindInstalledNote : `${Resources.kindInstalledNote}${Resources.titleSeparator}${version}`;
  }

  public static formatKindUnavailableNote(missingTool: string | null): string {
    return Object.isNull(missingTool) ? Resources.kindUnavailableNote : `Needs ${missingTool} first`;
  }

  public static formatShownAs(name: string, kind: string): string {
    return `Shown as "${name}${Resources.titleSeparator}${kind}"`;
  }

  public static formatExistingFolderNote(folder: string): string {
    return `Folder: ${folder}`;
  }

  public static formatUnavailableStep(reason: string | null): string {
    return Object.isNull(reason) ? Resources.unknownUnavailableStep : `${reason} Once it has, choose Try again.`;
  }

  public static formatToolInstallStep(kind: string): string {
    return `TeamRun doesn't install ${kind} itself. Add runs its install command in a terminal below and adds the provider once it finds ${kind}; if you install it another way, choose Try again:`;
  }

  public static nextProviderName(taken: readonly string[]): string {
    const used = new Set(taken.map(t => t.toLocaleLowerCase()));
    const free = Resources.providerNames.find(t => !used.has(t.toLocaleLowerCase()));
    if (!Object.isUndefined(free))
      return free;
    let number = 2;
    while (used.has(`${Resources.spareProviderName} ${number}`.toLocaleLowerCase()))
      number++;
    return `${Resources.spareProviderName} ${number}`;
  }

  public static installProgressOf(installation: ProviderKindInstallation): string {
    if (!installation.cancellable)
      return "setting up";
    const percent = installation.total === 0 ? 0 : Math.floor(installation.received * Resources.percentScale / installation.total);
    return `${percent}%`;
  }

  public static formatShortcut(...keys: readonly string[]): string {
    return keys.join("+");
  }

  public static formatHeldCode(index: number): string {
    return `\ue080${index}\ue081`;
  }

  public static formatWaitingMenu(text: string): string {
    return `More actions for "${text}"`;
  }

  public static formatSteerWaits(refusal: string): string {
    return `Waits for the reply to end. ${refusal}`;
  }

  public static formatSteerHeld(hold: SteerHold, provider: string): string {
    switch (hold) {
      case SteerHold.Tool:
        return `Waits until ${provider} uses a tool or the reply ends.`;
      case SteerHold.Question:
        return "Waits until the question is answered.";
      case SteerHold.ReplyEnd:
        return Resources.formatSteerWaits(`This version of ${provider} can't read a message during its reply.`);
    }
  }

  public static formatProviderMenu(label: string): string {
    return `More actions for ${label}`;
  }

  public static formatTerminalHeading(title: string): string {
    return `Terminal${Resources.titleSeparator}${title}`;
  }

  public static formatCloseTerminal(title: string): string {
    return `Close ${title}`;
  }

  public static formatSignInTerminal(provider: string, kind: string): string {
    const title = `${Resources.signInLabel} to ${kind}`;
    return provider === kind ? title : `${title}${Resources.titleSeparator}${provider}`;
  }

  public static formatKindAction(action: string, kind: string): string {
    return `${action} ${kind}`;
  }

  public static formatSameSignIn(label: string): string {
    return `Same sign-in as ${label}`;
  }

  public static formatProfileFolder(path: string): string {
    return `${Resources.profileFolderLabel}: ${path}`;
  }

  public static formatServerAddress(address: string): string {
    return `Server: ${address}`;
  }

  public static formatBinaryPath(path: string): string {
    return `Runs ${path}`;
  }

  public static formatApiKeyUsedBy(names: readonly string[]): string {
    return `Used by ${names.join(", ")}.`;
  }

  public static formatRemoveApiKey(label: string, providers: readonly string[]): string {
    const question = `Remove the API key ${label}? TeamRun deletes its value for good, so if the vendor showed it only once, you'd need a new key.`;
    if (providers.length === 0)
      return question;
    const names = Resources.formatNames(providers);
    return providers.length === 1 ? `${question} The provider ${names} uses it and goes back to its own sign-in.`
      : `${question} The providers ${names} use it and go back to their own sign-ins.`;
  }

  public static formatProviderApiKeyOption(label: string): string {
    return `The API key ${label}`;
  }

  public static formatProviderVendorApiKeyOption(label: string, vendor: string): string {
    return `The ${vendor} API key ${label}`;
  }

  public static formatProviderApiKeyHint(kind: string, vendors: readonly string[]): string {
    return `${Resources.providerApiKeyHints.get(kind) ?? Resources.providerApiKeyReplacesSignIn} Add ${vendors.join(" or ")} keys under Settings, API keys.`;
  }

  public static formatProviderApiKeyInUse(label: string | null, throughHelper: boolean = false, updates: boolean = false): string {
    const named = Object.isNull(label) ? "Runs on an API key" : `Runs on the API key ${label}`;
    if (!throughHelper)
      return named;
    return updates ? `${named}, through TeamRun's key helper. Update Claude Code to ${ProtocolResources.claudeKeyDescriptorVersion} `
      + "or later so it reads the key once when it starts." : `${named}, through TeamRun's key helper.`;
  }

  public static formatApiKeyDescription(vendor: string, used: string): string {
    return `${vendor} key ${Resources.maskedApiKey}. ${used}`;
  }

  public static formatInstructionDefaultChanged(name: string): string {
    return `${name}: the default changed, compare`;
  }

  public static formatInstructionMarkdownLabel(name: string): string {
    return `${name}, Markdown`;
  }

  public static formatOneAccount(kind: string): string {
    return `${Resources.oneAccountLabel}: ${kind}`;
  }

  public static formatAccountOrder(kind: string, now: string | null, next: string | null): string {
    if (Object.isNull(now))
      return `No ${kind} account in the order can be used now.`;
    const then = Object.isNull(next) ? "No other account in the order can take over now." : `When its usage runs out, they go on with ${next}.`;
    return `All teammates on ${kind} use ${now}. ${then}`;
  }

  public static formatShortAccountOrder(kind: string): string {
    return `The order needs two ${kind} accounts. Until then, each teammate uses its own.`;
  }

  public static formatModelsNotOffered(models: readonly string[]): string {
    const named = new Intl.ListFormat("en-US", { type: "disjunction" }).format(models);
    return `Doesn't offer ${named}, so teammates on ${models.length === 1 ? "that model" : "those models"} skip it.`;
  }

  public static formatAccountResets(resets: readonly string[]): string {
    return `Resets ${resets.join(", ")}`;
  }

  public static formatPeriodReset(period: string, time: string): string {
    return `${period.toLowerCase()} ${time}`;
  }

  public static formatRowAction(action: string, name: string): string {
    return `${action} ${name}`;
  }

  public static formatGrantChat(title: string | null, teammateName: string | null): string {
    const chat = title ?? Resources.deletedChatLabel;
    return Object.isNull(teammateName) ? chat : `${chat}${Resources.titleSeparator}${teammateName}`;
  }

  public static formatMessageSearchDetail(teammate: string, chat: string, since: string): string {
    return `${teammate} in ${chat}${Resources.titleSeparator}${since}`;
  }

  public static formatAge(milliseconds: number): string {
    const minutes = Math.floor(milliseconds / Resources.minuteMilliseconds);
    if (minutes < 1)
      return Resources.todayNowLabel;
    if (minutes < Resources.hourMinutes)
      return `${minutes} min`;
    const hours = Math.floor(minutes / Resources.hourMinutes);
    return hours < Resources.dayHours ? `${hours} h` : `${Math.floor(hours / Resources.dayHours)} d`;
  }

  public static formatTodayRow(count: number): string {
    return count === 0 ? Resources.todayTitle : `${Resources.todayTitle}, ${count}`;
  }

  public static formatTodayFailed(count: number): string {
    return `· ${count} failed`;
  }

  public static formatTodayPullRequestId(url: string): string {
    return `nol-teamrun-today-pull-request-${encodeURIComponent(url)}`;
  }

  public static formatTodayFlagId(id: string): string {
    return `nol-teamrun-today-flag-${id}`;
  }

  public static formatSignedOutOf(label: string): string {
    return `Signed out of “${label}”`;
  }

  public static formatSignInTo(label: string): string {
    return `${Resources.signInLabel} to ${label}`;
  }

  public static formatSince(milliseconds: number): string {
    const minutes = Math.floor(milliseconds / Resources.minuteMilliseconds);
    const unit = Resources.relativeTimeUnits.findLast(t => minutes >= t.minutes);
    return Object.isUndefined(unit) ? Resources.justNowLabel : Resources.relativeTime.format(-Math.floor(minutes / unit.minutes), unit.unit);
  }

  public static formatAgo(minutes: number): string {
    if (minutes < 1)
      return Resources.justNowLabel;
    if (minutes < Resources.hourMinutes)
      return `${minutes} min ago`;
    const hours = Math.floor(minutes / Resources.hourMinutes);
    return hours < Resources.dayHours ? `${hours} h ago` : `${Math.floor(hours / Resources.dayHours)} d ago`;
  }

  public static formatSearched(ago: string): string {
    return `Searched ${ago}`;
  }

  public static formatLookingFor(kinds: readonly string[]): string {
    const named = kinds.slice(0, Resources.lookedForKinds);
    if (kinds.length > named.length)
      return `Looking for ${named.join(", ")} and the others…`;
    return named.length > 1 ? `Looking for ${named.slice(0, -1).join(", ")} and ${named.at(-1)}…` : `Looking for ${named.join("")}…`;
  }

  public static formatAddFound(name: string, about: string): string {
    return `${Resources.addFoundLabel} ${name}, ${about}`;
  }

  public static formatSharedMcpServersUnread(error: string): string {
    return `The shared servers couldn't be read: ${error}`;
  }

  public static formatDeleteSharedMcpServer(name: string): string {
    return `Delete the shared MCP server ${name}? Providers and teammates stop getting it from their next session.`;
  }

  public static formatSharedMcpTeammate(server: string, teammate: string): string {
    return `${server} for ${teammate}`;
  }

  public static formatSharedMcpVariableSource(variable: string): string {
    return `Where ${variable} comes from`;
  }

  public static formatSharedMcpReveal(variable: string, shown: boolean): string {
    return `${shown ? "Hide" : "Show"} the value of ${variable}`;
  }

  public static formatSharedMcpSecretUpdated(at: string): string {
    return `Updated ${at}`;
  }

  public static formatSharedMcpMovedToSaved(variables: readonly string[]): string {
    return `${variables.join(", ")} now ${variables.length === 1 ? "takes a saved secret" : "take saved secrets"}. Saving keeps what you typed.`;
  }

  public static formatSharedMcpSecretsSaved(server: string, variables: readonly string[]): string {
    return `Saved ${variables.join(", ")} for ${server}, encrypted and protected by your system's secret store.`;
  }

  public static formatSharedMcpSecret(variable: string): string {
    return `Value of ${variable}`;
  }

  public static formatOwnMcpServersUnread(error: string): string {
    return `TeamRun couldn't read its configuration: ${error}`;
  }

  public static formatNewChatWith(name: string): string {
    return `New chat with ${name}`;
  }

  public static formatDeleteTeammate(name: string): string {
    return `Delete @${name}? Their memberships will be removed. Existing messages will keep their name.`;
  }

  public static formatDeleteFinishedTitle(count: number): string {
    return count === 1 ? Resources.deleteFinishedTaskTitle : `Delete all ${count} finished tasks?`;
  }

  public static formatDeleteFinishedText(count: number): string {
    return count === 1 ? Resources.deleteFinishedTaskText : Resources.deleteFinishedTasksText;
  }

  public static formatExitCode(code: number): string {
    return `Exited with code ${code}`;
  }

  public static formatNestedExitCode(code: number): string {
    return `exit code ${code}`;
  }

  public static formatChooseMode(name: string): string {
    return `Choose once which permissions ${name} has in this chat. You can send after that.`;
  }

  public static formatGoesOnThen(messages: number, reminders: number): string | null {
    const parts = [...messages === 0 ? [] : [Resources.formatCount(messages, "message", "messages")],
      ...reminders === 0 ? [] : [Resources.formatCount(reminders, "reminder", "reminders")]];
    return parts.length === 0 ? null : `${parts.join(" and ")} ${messages + reminders === 1 ? "goes" : "go"} on then.`;
  }

  public static formatNoProviderYet(found: readonly string[], signedOut: readonly string[]): string {
    const names = new Intl.ListFormat("en-US");
    const named = found.length === 0 ? "" : ` Found on this computer: ${names.format(found)}.`;
    const unsigned = signedOut.length === 0 ? "" : ` Installed, not signed in: ${names.format(signedOut)}.`;
    return `A chat needs a provider to answer.${named}${unsigned} Add one on the Providers page.`;
  }

  public static formatSignedOutKind(kind: string): string {
    return `${kind} isn't signed in.`;
  }

  public static formatProviderNotSignedIn(kind: string): string {
    return `${Resources.formatSignedOutKind(kind)} Choose Providers to connect one.`;
  }

  public static formatProviderModelsUnavailable(kind: string): string {
    return `${kind} can't list its models, so it can't reply. Choose Providers to check its sign-in.`;
  }

  public static formatModelsCameBackEmpty(kind: string): string {
    return `${kind}'s model list came back empty. Choose ${Resources.refreshModelsLabel} to try again.`;
  }

  public static formatModelNotAvailable(fallback: string, model: string): string {
    return `${fallback}, ${model} not available`;
  }

  public static formatSpeedUnavailable(reason: string, served: string | null = null): string | null {
    return reason === Resources.speedPendingReason ? null
      : `${Resources.speedReasons[reason] ?? Resources.speedUnavailableNote} ${Object.isNull(served) ? Resources.standardSpeedNote : `Replies run at ${served} speed.`}`;
  }

  public static formatUsageHandOffField(position: number): string {
    return `Hand-off teammate ${position}`;
  }

  public static formatEffort(effort: string | null): string {
    return Object.isNull(effort) ? Resources.modelDefaultEffort : ModelNames.levelName(effort);
  }

  public static formatWithPlanChange(note: string, kind: string, profileDir: string | null): string {
    const hint = Resources.planChangeHints.get(kind);
    return Object.isUndefined(hint) ? note : `${note} ${hint(profileDir)}`;
  }

  public static formatCopilotPlanChange(profileDir: string | null): string {
    const login = Object.isNull(profileDir) ? "copilot login in a terminal" : `copilot login in a terminal with COPILOT_HOME set to ${profileDir}`;
    return `If your Copilot plan changed, sign in again by running ${login}, then choose ${Resources.refreshModelsLabel}; until then Copilot keeps the old plan's models.`;
  }

  public static formatPlanIncludesOnly(plan: string, model: string): string {
    return `Your ${plan} plan currently includes only ${model}, which automatically selects the best available model for each task.`;
  }

  public static formatModelsAwaitFirstReply(kind: string): string {
    return `${kind}'s models aren't listed yet. They show after this provider's first reply; until then it uses its own default.`;
  }

  public static formatModelsNotListed(kind: string): string {
    return `${kind} doesn't list its models, so it uses its own default.`;
  }

  public static formatSignedOut(label: string): string {
    return `Signed out of “${label}”.`;
  }

  public static formatSignOutUnknown(label: string): string {
    return `TeamRun couldn't tell whether “${label}” finished signing out: its terminal closed without the command's exit code.`;
  }

  public static formatStillSignedIn(label: string): string {
    return `“${label}” is still signed in.`;
  }

  public static formatSignOut(label: string, kind: string): string {
    return `Sign out of “${label}”? ${kind} forgets its sign-in in this connection's profile folder, so a reply it's running now may fail, and teammates using this ` +
      "connection can't reply until it signs in again.";
  }

  public static formatSignOutShared(label: string, kind: string): string {
    return `Sign out of “${label}”? ${kind} keeps its sign-in in this computer's keychain, shared with your own ${kind} CLI, so this signs your ${kind} CLI out ` +
      `too, and signing in again replaces its sign-in. A reply it's running now may fail, and teammates using this connection can't reply until it ` +
      "signs in again.";
  }

  public static formatSignOutPersonal(label: string, kind: string): string {
    return `Sign out of “${label}”? It runs in your own ${kind} home with its sign-in, shared with your own ${kind} CLI, so this signs your ${kind} CLI out ` +
      `too, and signing in again replaces its sign-in. A reply it's running now may fail, and teammates using this connection can't reply until it ` +
      "signs in again.";
  }

  public static formatSignOutByCommand(label: string, kind: string, command: string, folder: string): string {
    return `${kind} signs “${label}” out with its own command. TeamRun runs ${command} in a terminal with this connection's profile folder, ${folder}, ` +
      "where you choose what to sign out of, and closes it once the command ends without an error. A reply running now may fail.";
  }

  public static formatSignOutInTool(label: string, kind: string, command: string, folder: string): string {
    return `${kind} signs “${label}” out only in its own session. TeamRun opens it in a terminal with this connection's profile folder, ${folder}, where you type ` +
      `${command}, then leave it. ${kind} may keep its sign-in in this computer's keychain, which other connections can share, so they may sign out too, and a ` +
      "reply running now may fail.";
  }

  public static formatUsageResets(available: number, expires: string | null, title: string | null = null): string {
    const count = title ?? (available === 1 ? "1 free reset" : `${available} free resets`);
    return Object.isNull(expires) ? count : `${count}, use ${available === 1 ? "it" : "one"} by ${expires}`;
  }

  public static formatTimeToday(time: string): string {
    return `${time} today`;
  }

  public static formatTimeTomorrow(time: string): string {
    return `${time} tomorrow`;
  }

  public static formatLimitName(label: string): string {
    return `the ${label} limit`;
  }

  public static formatLeftOf(percent: number, period: string): string {
    return `${percent}% of ${period}`;
  }

  public static formatResetQuestion(available: number, left: string | null): string {
    const several = available > 1;
    const rest = !Object.isNull(left) ? ` You still have ${left} left.` : several ? ` You'll have ${available - 1} left.` : "";
    return `Use ${several ? "one" : "your"} free reset now?${rest} You can't undo this.`;
  }

  public static formatResetName(kind: string, expires: string | null): string {
    return `${kind}, ${Object.isNull(expires) ? Resources.noEndDateText : `ends ${expires}`}`;
  }

  public static formatNamedResetQuestion(name: string, description: string | null, left: string | null): string {
    const gives = Object.isNull(description) ? "" : ` ${description}${/[.!?]$/u.test(description) ? "" : "."}`;
    return `Use this reset now? ${name}.${gives}${Object.isNull(left) ? "" : ` You still have ${left} left.`} You can't undo this.`;
  }

  public static formatUseReset(name: string, provider: string): string {
    return `${Resources.useResetLabel}: ${name}, ${provider}`;
  }

  public static formatMoreResets(count: number, provider: string): string {
    return `${count} more, ${provider} doesn't say when ${count === 1 ? "it ends" : "they end"}`;
  }

  public static formatRemoveQuestion(lines: readonly ProviderRemovalLine[]): string {
    return [Resources.removeQuestion, ...lines.map(t => Resources.formatRemovalLine(t))].join(" ");
  }

  private static formatRemovalLine({ use, names, goesOnWith }: ProviderRemovalLine): string {
    const who = Resources.formatNames(names.map(t => Resources.formatMention(t)));
    const isOne = names.length === 1;
    const goes = isOne ? "goes" : "go";
    if (use === ProviderUse.Listed) {
      const listed = `${who} only ${isOne ? "has" : "have"} it in their Sustain list`;
      return Object.isNull(goesOnWith) ? `${listed}.` : `${listed} and ${isOne ? "stays" : "stay"} on ${goesOnWith}.`;
    }
    if (Object.isNull(goesOnWith))
      return `${who} ${isOne ? "uses" : "use"} it and will stop answering until you give them another provider.`;
    switch (use) {
      case ProviderUse.Own:
        return `${who} ${isOne ? "uses" : "use"} it and ${goes} on with ${goesOnWith}.`;
      case ProviderUse.WorksOn:
        return `${who} ${isOne ? "works" : "work"} on it now and ${goes} on with ${goesOnWith}.`;
      case ProviderUse.Chat:
        return `${who} ${isOne ? "uses" : "use"} it in a chat and ${goes} on with ${goesOnWith} there.`;
    }
  }

  public static formatNewFolder(dataFolder: string | null, kind: string, name: string): string {
    if (Object.isNull(dataFolder))
      return `TeamRun makes a folder named ${name} for the provider in its data folder.`;

    const separator = dataFolder.includes(Resources.backslash) ? Resources.backslash : Resources.slash;
    return `TeamRun makes the folder ${[dataFolder, ProtocolResources.profilesDirectoryName, kind, name].join(separator)} for the provider.`;
  }

  public static formatToolFound(kind: string, version: string | null): string {
    return `Installed: TeamRun runs ${kind} through its command-line tool${Object.isNull(version) ? "" : `, version ${version}`}, found on this computer.`;
  }

  public static formatToolMissing(kind: string): string {
    return `Not installed: TeamRun runs ${kind} through its command-line tool, which isn't on this computer.`;
  }

  public static formatOwnCopyInstalled(kind: string, version: string | null, update: string | null): string {
    const installed = `Installed: TeamRun runs ${kind} through a copy it installed itself${Object.isNull(version) ? "" : `, version ${version}`}.`;
    return Object.isNull(update) ? installed : `${installed} Version ${update} is available.`;
  }

  public static formatOwnCopyMissing(kind: string): string {
    return `Not installed: TeamRun runs ${kind} through a copy it downloads and installs itself, not one you installed.`;
  }

  public static formatTerminalInstallTitle(displayName: string): string {
    return `${Resources.installLabel} ${displayName}`;
  }

  public static formatTerminalSignInTitle(label: string): string {
    return Resources.formatTerminalTitle(Resources.signInLabel, label);
  }

  public static formatTerminalSignOutTitle(label: string): string {
    return Resources.formatTerminalTitle(Resources.signOutLabel, label);
  }

  public static formatNewFolderNameless(label: string): string {
    return `The name "${label}" has no character a folder name can use. Choose another name.`;
  }

  public static foldsServerAddress(kind: string): boolean {
    return Resources.serverAddressHints.has(kind);
  }

  public static serverAddressHintFor(kind: string, choosesKey: boolean): string {
    return (choosesKey ? Resources.serverAddressKeyHints.get(kind) : undefined) ?? Resources.serverAddressHints.get(kind) ?? Resources.serverAddressHint;
  }

  public static profileHintFor(kind: string, sharesSignIn: boolean = false, windows: boolean = false): string {
    if (kind.length === 0)
      return Resources.noProviderProfileHint;

    return (sharesSignIn ? Resources.sharedSignInProfileHints.get(kind) : undefined) ?? (windows ? Resources.windowsProfileHints.get(kind) : undefined)
      ?? Resources.profileHints.get(kind) ?? Resources.profileHint;
  }

  private static formatTerminalTitle(action: string, label: string): string {
    const title = `${action} ${label}`;
    if (title.length <= Resources.terminalTitleLimit)
      return title;
    let kept = String.empty;
    for (const character of title) {
      if (kept.length + character.length >= Resources.terminalTitleLimit)
        break;
      kept += character;
    }
    return `${kept}${Resources.ellipsis}`;
  }

  public static formatSharedMcpSignInNeeded(reason: string): string {
    return `Needs a new sign-in. ${reason}`;
  }

  public static formatSharedMcpSignIn(server: string): string {
    return `Sign in to ${server}`;
  }

  public static formatSharedMcpRow(server: string, state: string, on: readonly string[], canUse: string | null): string {
    return [server, state, ...on.length === 0 ? [] : [`on for ${on.join(Resources.sharedMcpNameSeparator)}`], ...Object.isNull(canUse) ? [] : [canUse]]
      .join(Resources.sharedMcpNameSeparator);
  }

  public static formatSharedMcpUnset(variables: readonly string[]): string {
    return `${variables.join(Resources.sharedMcpNameSeparator)} not set`;
  }

  public static formatSharedMcpCanUse(count: number, isOn: boolean): string {
    return isOn ? `${count} more can use it` : `${count} ${count === 1 ? "provider" : "providers"} can use it`;
  }

  public static formatSharedMcpCantTake(count: number): string {
    return `${count} can't take it yet`;
  }

  public static formatSharedMcpReasonGroup(providers: readonly string[], reason: string): string {
    return `${providers.join(Resources.sharedMcpNameSeparator)}: ${reason}`;
  }

  public static formatSharedMcpProviderSwitch(server: string, provider: string): string {
    return `${server} for ${provider}`;
  }

  public static formatOwnMcpServersSwitch(provider: string): string {
    return `Use ${provider}'s own servers`;
  }

  public static formatSharedMcpRemoveException(teammate: string): string {
    return `Remove ${teammate}'s exception`;
  }

  public static formatSharedMcpSignOut(server: string): string {
    return `Sign out of ${server}`;
  }

  public static formatBrowserShowPage(url: string): string {
    return `Bring ${url} forward in the chat's page`;
  }

  public static formatBrowserElement(name: string | null): string {
    return Object.isNull(name) ? Resources.browserUnnamedElement : `"${name}"`;
  }

  public static formatBrowserStaleNote(tool: string): string {
    return Resources.browserStale[tool] ?? "the page changed before it acted, so nothing happened";
  }

  public static formatBrowserClicked(element: string, phase: BrowserStepPhase, why: string | null): string {
    return Resources.browserStep(new BrowserStepWords(`Clicked ${element}`, `Clicking ${element}`, `Didn't click ${element}`), phase, [why]);
  }

  public static formatBrowserTyped(element: string, isSecret: boolean, phase: BrowserStepPhase, why: string | null): string {
    return Resources.browserStep(new BrowserStepWords(`Typed into ${element}`, `Typing into ${element}`, `Didn't type into ${element}`), phase, [isSecret ? Resources.browserHiddenNote : null, why]);
  }

  public static formatBrowserPressed(key: string, phase: BrowserStepPhase, why: string | null): string {
    return Resources.browserStep(new BrowserStepWords(`Pressed ${key}`, `Pressing ${key}`, `Didn't press ${key}`), phase, [why]);
  }

  public static formatBrowserWent(action: string, phase: BrowserStepPhase, why: string | null): string {
    return Resources.browserStep(Resources.browserWent[action] ?? new BrowserStepWords(`Went ${action}`, `Going ${action}`, `Didn't go ${action}`), phase, [why]);
  }

  public static formatBrowserOpened(url: string, phase: BrowserStepPhase, why: string | null): string {
    return Resources.browserStep(new BrowserStepWords(`Opened ${url}`, `Opening ${url}`, `Didn't open ${url}`), phase, [why]);
  }

  public static formatBrowserRefusedSite(url: string): string {
    return [`Couldn't open ${URL.parse(url)?.host ?? url}`, Resources.browserNotAllowedNote].join(Resources.browserStepSeparator);
  }

  public static formatBrowserRead(tool: string, url: string | null, phase: BrowserStepPhase, why: string | null): string {
    const words = Resources.browserReads[tool] ?? new BrowserStepWords("Used", "Using", "use");
    const target = url ?? Resources.browserThePage;
    return Resources.browserStep(new BrowserStepWords(`${words.done} ${target}`, `${words.doing} ${target}`, `Couldn't ${words.undone} ${target}`), phase, [why]);
  }

  public static isBrowserReading(tool: string): boolean {
    return Object.hasOwn(Resources.browserReads, tool);
  }

  public static formatLowRiskRead(words: LowRiskReadWords, url: string | null, text: string | null): string {
    const done = Object.isNull(text) ? words.same : `waited for "${text}"`;
    return Object.isNull(url) ? done : Object.isNull(text) ? `${words.changed} ${url}` : `${done} on ${url}`;
  }

  public static formatLowRiskLine(requester: string, steps: readonly string[]): string {
    return `${Resources.lowRiskLead}${requester} ${steps.join(Resources.browserStepSeparator)}`;
  }

  private static browserStep(words: BrowserStepWords, phase: BrowserStepPhase, notes: readonly (string | null)[]): string {
    const shown = phase === BrowserStepPhase.Running ? words.doing : phase === BrowserStepPhase.Done ? words.done : words.undone;
    return [shown, ...notes.filter(t => !Object.isNull(t))].join(Resources.browserStepSeparator);
  }

  public static cutNamesOf(names: readonly string[]): readonly string[] {
    return names.map((_, index) => index === 0 ? names.join(Resources.wakeNamesSeparator)
      : `${names.slice(0, names.length - index).join(Resources.wakeNamesSeparator)}${Resources.cutNamesMark}`);
  }

  public static formatTaskTitle(command: string): string {
    const title = TextCut.toPoints(command, Resources.taskTitleLength);
    return title.length === command.length ? command : title.trimEnd() + Resources.ellipsis;
  }

  public static leastCutOf(text: string): string {
    return text.replace(Resources.cutRestPattern, Resources.cutNamesMark);
  }

  public static formatGroupedWork(duration: string): string {
    return ` · worked for ${duration}`;
  }

  public static formatGroupedWorking(duration: string): string {
    return ` · working for ${duration}`;
  }

  public static formatNameList(names: readonly string[]): string {
    const last = names.slice(-1).join();
    return names.length < 2 ? last : `${names.slice(0, -1).join(Resources.wakeNamesSeparator)}${Resources.lastNameSeparator}${last}`;
  }

  public static formatNamedWork(duration: string): string {
    return ` worked for ${duration}`;
  }

  public static formatNamedWorking(duration: string): string {
    return ` working for ${duration}`;
  }

  public static formatTurnsWaiting(count: number): string {
    return `${count} waiting`;
  }

  public static formatNamesTo(sender: string, names: readonly string[]): string {
    return `${sender} to ${names.length === 0 ? Resources.sentTeammateName : names.join(Resources.wakeNamesSeparator)}`;
  }

  public static formatStepEnding(status: ToolCallStatus, error: string | null): string {
    const code = Object.isNull(error) ? undefined : Resources.stepExitPattern.exec(error)?.[1];
    return !Object.isUndefined(code) ? `${Resources.workFailedWord} (exit code ${code})`
      : status === ToolCallStatus.Succeeded || status === ToolCallStatus.Running || status === ToolCallStatus.Pending ? String.empty : Resources.workStepEndings[status];
  }

  public static formatBackgroundTasks(count: number): string {
    return `${count} ${count === 1 ? "task" : "tasks"} finished`;
  }

  public static formatWorkCommands(count: number): string {
    return `${count} ${count === 1 ? "command" : "commands"}`;
  }

  public static formatWorkReminders(count: number): string {
    return `${count} ${count === 1 ? "reminder" : "reminders"}`;
  }

  public static formatWorkTeamRunNotes(count: number): string {
    return `${count} ${count === 1 ? "note" : "notes"} from TeamRun`;
  }

  public static formatWorkSubAgents(count: number): string {
    return `${count} ${count === 1 ? "sub-agent" : "sub-agents"}`;
  }

  public static formatWorkFailed(count: number): string {
    return `${count} failed`;
  }

  public static formatGroupedFailed(failed: number): string {
    return failed === 0 ? String.empty : `${Resources.workSeparator}${Resources.formatWorkFailed(failed)}`;
  }

  public static formatWorkSent(count: number): string {
    return `${count} sent`;
  }

  private static workedOf(run: AutomationRun, now: number): number {
    return Object.isNull(run.startedAt) ? 0 : Math.max((Object.isNull(run.endedAt) ? now : Date.parse(run.endedAt)) - Date.parse(run.startedAt), 0);
  }
}
