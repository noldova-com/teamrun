/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import * as api from "@noldova/teamrun.core";

@TestClass
export class CoreApiTests {
  @TestMethod
  public exportsTheCompleteCatalog(): void {
    const expected = [
      "ActiveRun", "ChatTitles", "ChatTitle", "TitleLanguage", "TitleModel", "ApprovalAsk", "CommandAsk", "ApprovalScopesMigration", "BackgroundTasksMigration", "ClearedPlansMigration", "PlacementNameOrderMigration", "ApprovalsService", "AttachmentStore", "BackgroundTasksService", "ChangeEntity", "DenyingTurn", "CommandExit", "ChatEngine", "ChatsService", "DatabaseContext", "DraftsMigration",
      "DraftsService", "EventHub", "EventSubscription", "ForgottenSessionsMigration", "ForkRequest", "SessionCompaction", "GitIgnores", "IgnoredPaths", "Guid", "ChatSummary", "Handover", "HandoverHistory", "HandoverNote", "HandoverPrompt", "SummaryPrompt", "HandoverSummary", "HandoverSummaryKindsMigration", "CheckpointFoldersMigration", "HandoverTurn", "HandoverRange", "HandoverEnds", "ImageSizeReader", "InitialMigration", "HeldWake", "LastingWork", "LastingWorkKind", "RunningReply", "McpEndpoint", "MessagesService", "MigrationCatalog", "MovableCommand", "ParticipantContext", "ReadOnlyLaunch", "ModeLevels", "ModeGate", "ModeGateItem", "HelperPlanner", "ModeGateCeiling", "ModeGateVerdict", "ModeGatePath", "LaunchServers", "PermissionAnswer", "PermissionAsk", "PlanReading", "PlanUsageService", "PreferencesMigration", "ProfileSearch", "ProjectlessConversationsMigration", "ProviderNamesMigration", "ProviderKindVersions", "SemanticVersion", "RenamedJsonField",
        "ProjectActivity", "ProjectImageReader", "ProjectsService", "ProvidersService", "ProviderKindRegistry",
      "ProviderKindsService", "OfferedSettings", "SettingRefusal", "OrganizationChatOpening", "OutsideReply", "OutsideReplyState", "OwedWake", "OwedWakes", "QuestionAsk", "SendAllowance", "VacuumRoom", "SteppedWork", "UnflushedTransaction", "SearchIndexRebuild", "MessageChangeCut", "StepPace", "QueuedAnswer", "ReadingPositionsMigration", "RunOutputsMigration", "MessageTextMigration", "ReadingPositionsService", "ReplyCheckpoints", "ReplyCheckpointsMigration", "ReplyIdentityMigration", "WaitingMessagesMigration", "MemberToken", "MemberTokens", "ModeCeiling", "ReplyRun", "ReplyWork", "ReportedSharedMcpFailures", "RequestDispatcher", "Resources", "SecretMask", "SendAsk", "SessionTokens", "SharedImages", "SharedMcpAccess", "ChatAccountConsent", "GitHubAccountAsks", "SharedMcpFailure", "SharedMcpFailureKind", "SharedMcpRefusal", "SharedMcpSelection", "SharedMcpServersMigration", "SharedMcpServersService", "SharedMcpValues", "SignInCheck", "StoppedCommands", "TeammateCommand", "TaskEnd", "TaskStart", "TeammatesMigration", "TeammatesService", "OrganizationService", "DepartmentsMigration", "OrganizationMessagesMigration", "OrganizationMessagesDropMigration", "UniqueIndexNamesMigration", "NodeTypesMigration", "TeammatePlacementsMigration", "OrganizationsMigration", "TeammateLastRepliesMigration", "TimeoutException", "ReplyEndedException", "CoreException", "ApprovalNotDeniableException", "DiskRoomException", "OwnSummaryUnansweredException", "GuidFormatException", "ToolCallImage", "ToolCallPermission", "ToolCallRecord",
      "TurnDetail", "TurnOutcome", "TurnMemory", "TurnRequest", "TurnResult", "TurnRetry", "TurnStart", "TurnSteer", "TurnTools", "TurnWake", "LimitPoolsMigration", "MessageFacts", "MessageFactsMigration", "MessageContentsMigration", "MessageCompaction", "DiskRoom", "ExpandedRecord", "LongValue", "CompactMessage", "SearchedText", "StoredValues", "LimitedAccount", "LimitStop", "UsageLimit", "WakeReach", "WakeTurn", "AccountLimitsMigration", "SustainAttemptsMigration", "SustainAttemptReasonsMigration", "HandoverSummariesMigration", "SummaryTurn", "TitleTurn", "AccountLimits", "SustainRouter",
      "ApiKeysMigration", "ReplyPanelIndexesMigration", "OrganizationChatTitlesMigration", "PlanRepliesIndexMigration",
      "CreatedPullRequestsMigration", "ListedApprovalsIndexMigration", "NodeTypeColorsMigration", "OwedReclaimsMigration", "OwedRemovalsMigration", "OwedRemovalKind", "OwedRemovalStore", "AttachmentNames", "AttachmentRemovals", "OwnFiles", "OutsideDataFolderException", "CoalescedChangesMigration", "HistoryIndexesMigration", "OpenReplyStepsMigration", "MessageChangeIdsMigration", "PersonFlagsMigration", "BranchPushesMigration", "DraftWritesMigration", "BranchPush", "GitPlace", "PullRequestClaims", "PushClaim", "PushLog", "PushLogEntry", "PushLogFile", "PushLogLine", "PushRemote", "PushStep", "ReplyPushes", "ShownPush",
      "BranchPushStore", "BranchPushesService", "CommandHeredoc", "CommandLauncher", "CommandScan", "CommandText", "CommandWords", "EarlierPushes", "KeptPushLogs", "OwedPushes", "PushLogReader", "PushRecorder", "PushStepReader", "PersonFlagStore", "PersonFlagsService", "OpenReplyStep", "SavedReply", "FoldedReply", "SteppedReply", "MessageQuery", "MessageMove", "MessageRow", "MovedMessages", "WaitingPlace", "MessageReach", "MessageTable", "ApiKeyStore", "ApiKeysService", "StoredApiKey",
      "RemovedApiKeyDigestsMigration", "RemovedApiKeyDigest",
      "CronSchedule", "ReminderReport", "SessionReminder", "SessionReminders", "SessionRemindersMigration", "TurnReminder",
      "InstructionEditsMigration", "InstructionEditStore", "InstructionsService", "StoredInstructionEdit", "StoredMessageReader",
      "CheckpointRestore", "ChatFolders", "ChatScratchFolders", "ChatScratchService", "ScratchRulesService", "ScratchActivity", "ScratchMeter", "ScratchTrashOutcome", "AcpAgentOffer", "AcpAgentsMigration", "AcpAgentsService", "AcpStoredAgent", "ChatNamesMigration", "ChatLayoutNamesMigration", "ChatWakesMigration", "ChatTitlesMigration", "ComputerUseGrantsService", "ComputerUseGrantTimings", "NodeTimer", "AppLook", "RememberedAppGrant", "ReplyEvidence", "WindowsService", "WorkFolder", "WorkingTreeChange", "CommandWrites", "CommandTargets", "ToolWindows", "FileSnapshot", "DiffRun", "DiffHunk", "FolderProbe", "FolderState", "SessionCarry", "ReplyStop", "SteerOutcome", "FolderCheckTimings"
    ];
    Assert.areEqual(expected.sort().join(","), Object.keys(api).sort().join(","));
  }
}
