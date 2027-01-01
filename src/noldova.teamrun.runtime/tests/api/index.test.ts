/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import * as api from "@noldova/teamrun.runtime";

@TestClass
export class RuntimeApiTests {
  @TestMethod
  public exportsTheCompleteCatalog(): void {
    const expected = [
      "TitleModelSetting", "AfterFirstAnswerMethod", "PageVersionMove", "PersonMethod", "AppDatabaseFiles", "ChangeGuard", "ChangeSubjects", "ChangeView", "ChatPagesRemover", "ChatTerminalsCloser", "CommandMoveTool", "AnswerPersonTool", "TakeWaitingMessagesTool", "PersonFlagTool", "CommandStartTool", "CommandTool", "SaveLog", "HeldRuntime", "HeldPart", "SaveStep", "LoggedSave", "DiskWaitNotice", "DiskWaits", "DispatchedMethod", "EventCallback", "EventForwarder", "FileShareMethod", "GrantedAttachmentMethod", "HopLimitSetting", "IdleCompactionSetting", "DailyBackupMethod", "RestorableBackupMethod", "DailyBackupLetGoMethod", "StoppedBackupNotice", "DailyBackupRepair", "DailyBackupSetting", "ClaudeMemorySetting", "ReplyStepLimitSetting", "WrittenTimes",
      "HostedMigrations", "InProcessCliContext", "LastingWorkReport", "MainProcessMethod", "McpHttpEndpoint", "McpHttpTransport", "MethodFailures", "FittedTool", "FittedTools", "StoppedReplies", "MethodTool", "ModuleDatabaseConnection", "OutsideConnectionMethod", "OutsideSessions", "PermissionTitle",
      "ModuleDatabaseProvider", "ModuleDatabaseReader", "ModuleDatabaseSession", "ModuleDatabaseTransaction", "PanelTool", "PermissionAnswerer", "ProviderCreateMethod", "ProviderKindRegistryFactory", "ProviderUpdateMethod", "ProviderUpdateNotices", "ProviderUpdatesSetting", "AutomationNotices", "AutomationProposeTool", "GitHubAutomationWatcher", "ReplyFailureNotices", "ReplyWork", "ReplyAwake", "OutsideSendMethod", "Resources", "RuntimeAppDescriptions",
      "GitHubRepositoryQuery",
      "RuntimeCommandStarter", "RuntimePart", "RuntimeException", "RuntimePartException", "ProcessNotStartedException", "RuntimeProcessStarter", "RuntimeRememberedAppGrants", "RuntimeScratchTrash", "RuntimeToolSession", "RuntimeToolSessions", "SendTool", "OwnRemindersTool", "OwnSettingsTool", "SessionResetTool", "IssueGiveTool", "ChatSettingsTool", "OrganizationPlaceTool", "OrganizationReadTool", "ReportTool", "ServedCalls", "SharedMcpAccounts", "SharedMcpSavedSignIn", "SharedMcpOauth", "SubAgentTool",
      "SubAgentMethod", "SubAgentTools", "CommandTools", "CreatedPullRequests", "PushRemotes", "CreatedPullRequestUnreadException", "TeammateCommandFolder",
      "TeamRunChange", "TeamRunChanges", "TeamRunTool", "TeamRunTools", "ToolUpdateChecks", "WaitingAnswers", "WindowClient", "WindowClients", "WireContent", "WorkingMethod",
      "Pages", "TeamRunPagesHost",
      "Dictation", "SherpaHearing", "SherpaSpeech", "SoundCutter", "SoundLeveler", "Understood", "VoiceEngine", "VoiceEngineMessage", "VoiceEngineProgram", "VoiceFolder", "VoiceProcess", "VoiceService", "VoiceSound"
    ];

    Assert.areEqual([...expected].sort().join(","), Object.keys(api).sort().join(","));
  }
}
