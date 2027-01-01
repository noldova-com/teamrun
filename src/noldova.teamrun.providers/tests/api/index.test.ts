/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import * as api from "@noldova/teamrun.providers";

@TestClass
export class ProvidersApiTests {
  @TestMethod
  public exportsTheCompleteCatalog(): void {
    const expected = [
      "WorkSlots",
      "AbortTimer", "AgentSdkQueryFactory", "AppServerClient", "AppServerClientInfo", "AppServerException", "AppServerInitialization", "SummaryText",
      "AppServerUnavailableException", "BoundedOutput", "TailOutput", "ClaudeAdapter", "ClaudeChat", "ClaudeCompactionReader", "ClaudeSessionFile",
      "ClaudeMemoryFolder", "ClaudeMemoryMerge", "ClaudeEnvironment", "ApiKeyGrant", "ApiKeyPrinter", "ApiKeyCommand", "ApiKeyServer", "ClaudeInput",
      "ClaudeLaunch", "ClaudePlan", "ClaudePrompt", "ClaudeReminders", "ClaudeCutTask", "ClaudeRun", "ClaudeSignInReader", "ClaudeSubAgents",
      "ClaudeDiagnostics", "ClaudeOutputScope", "ClaudeHiddenListener", "ClaudeHiddenWake", "ClaudeShownQuestions", "ClaudeKeyHandoff", "ClaudeKeyHandoffs",
      "ClaudeManagedPolicy", "ClaudePolicyReader", "CodexFileChange",
      "ClaudeTasks", "ClaudeTurn", "ClaudeUsageLedger", "ClaudeUsageReader", "CodexAccount", "CodexChildAnswer", "CodexAdapter", "CodexAppServerDownload", "CodexAppServerProgram", "CodexServerChoice", "CodexServerReading", "CodexKeyTicket", "CodexKeyStart", "CodexKeyDelivery", "CodexCompactionReader", "CodexSessionFile", "JsonlTail", "SessionFileCarry", "SessionLoss", "CodexEnvironment", "CodexItemReader", "CodexLogin", "CodexMoveEnds", "CodexMoves", "CodexSteers", "CodexRateLimits", "CodexRequestRouter", "CodexLeftAgents", "CodexSubAgents", "CodexTasks", "CodexTerminals", "CodexTurn",
      "CodexUsage", "CodexActivity", "CodexSharedServerStatuses", "CommandLineTool", "CommandResult", "CommandRunner", "CommandSource", "Deadline", "DeltaStream", "EditPatch",
      "ExecutableLocator", "ExecutableNotFoundException", "ExecutableSource", "ExecutableVersionReader", "FailureDescriber", "FoundServer", "HandlerSubscription",
      "ClaudeInstructions", "ClaudeProjectSetup", "InheritedMode", "InstructionFile", "PersonInstructions", "HomeInstructions", "AntigravityInstructions", "AcpAdapter", "AcpUsageReader", "AcpBackgroundReplies", "AcpActivity", "AcpChannel", "AcpClient", "AcpCommands", "AcpConfigOption", "AcpModelChoices", "AcpModelMember", "AcpSpeedOption", "AcpPermissionSwitch", "AcpPlan", "CurrentAcpClient", "AcpGatedTool", "AcpMcpTool", "AcpEnvironment", "AcpKeptSession", "AcpField", "AcpLaunch", "AcpLimitStop", "AcpAgentCatalog", "AcpAgentInstaller", "AcpCommandLine", "AcpInstallTools", "AcpRegistryIcons", "DownloadAddress", "GeneralAcpAdapter", "AcpRegistry", "AcpRegistryAgent", "AcpRegistryBinary", "AcpRegistryListing", "AcpRegistryPackage", "AcpRegistrySource", "AcpSession", "AcpSessionOpener", "AcpSubAgents", "AcpTasks", "AcpTerminalLaunch", "AcpTerminals", "AcpTurn", "ManagedProfile", "GeneralAcpAgent", "GeminiFolderTrust", "LocalAcpCommand", "LocalAdapter", "GrokAdapter", "GrokAgent", "GrokEnvironment", "GrokHome", "GrokShortHome", "GrokSignOutReader", "GrokSteering", "GrokToolGate", "GrokInheritedMode",
      "AntigravityAdapter", "AntigravityAgent", "AntigravityEnvironment", "AntigravityInstaller", "AntigravityInstallation", "AntigravityProfile", "AntigravityRelease", "AntigravityReleaseChannel", "AntigravityServer", "AntigravityServerChoice", "AntigravityUsageReader",
      "OpencodeAdapter", "OpencodeAgent", "OpencodeEnvironment", "OpencodeMcpServers", "OpencodeDataFolder", "OpencodeLevelReader",
      "FxAdapter", "FxAgent", "FxEnvironment", "FxSteering", "FxUsageReader",
      "MuseAdapter", "MuseAgent", "PiAdapter", "PiApiKeys", "PiAuthFile", "PiKeyEntry", "PiKeyHold", "PiRpcClient", "PiRefusedException", "PiRpcException", "PiTurn",
      "AcpRequestException", "CopilotAccountReader", "CopilotAdapter", "CopilotAgent", "CopilotHooks", "CopilotModelLister", "CopilotModelReader", "CopilotQuotaReader", "CopilotToDoReader", "CursorAboutReader", "CursorAdapter", "CursorAgent", "CursorEnvironment", "CursorInstaller", "CursorPermissions", "CursorProfile", "CursorRelease", "CursorReleaseTarget", "CursorQuestionReader", "CursorPlanReader", "CursorImageReader", "CursorToDoListReader", "GrokAccountReader", "GrokMcpServersReader", "GrokModelReader", "GrokUsageReader", "MessageFraming",
      "GrokImageReader", "GrokMcpBlockReader", "GrokModelListReader", "GrokQuestionReader", "GrokPlanReader", "ImageDataReader", "SavedImageFile", "ScratchFolder", "SavedImage", "CommandOutputDecoder", "ShellCommandReader", "TaskOutputFollower", "TaskOutputReader", "CommandTitleReader",
      "ShellDialect", "CommandKind", "CommandFlags", "CommandOptions", "CmdletParameters", "CmdletCall", "ShellRedirect", "ShellToken", "ShellTokenKind", "ShellTokenReader", "WriteKind", "WriteTargetReader", "WriteTargets",
      "InstallHeldException", "InvalidOperationException", "ModelUnavailableException", "JsonRpcError", "ListedProcess", "LocatedExecutable", "NodeProcessStarter", "PendingRequest", "ProcessCommand",
      "ProcessSecret", "SecretMask", "LaunchReach", "LeftGit", "LeftProcess",
      "PowershellSession", "ProcessExit", "ProcessOrigin", "ProcessTerminator", "ProcessTree", "ProviderAbilityTable", "ProviderTimings", "ReadOnlyMcpTools", "RequestSummary", "Resources", "ServedToolNames", "SharedMcpLaunch", "SharedMcpLauncher", "SharedMcpCommand", "StartedProcess", "TailBuffer", "ThreadStartResult", "TokenTotals", "UsageValues", "PlanDetails",
      "TerminalSecrets", "TerminalSignIn", "TerminalToolCall", "TerminalToolReader", "TerminalToolResult",
      "SendResultText", "TypedAction", "TypedBatchTool", "TypedCall", "TypedCallReader", "TypedDispatcher", "TypedTool", "TypedToolWords", "AcpTypedCall",
      "AcpSentCalls", "AcpServedCalls", "AcpHeldCall",
      "UnsupportedServerRequestException", "UsualFolder",
      "ZipDirectory",
      "AcpConnectionException", "AcpRegistryException", "AgentLaunchException", "ConfigurationUnreadableException", "ForkUnavailableException", "InstallCancelledException",
      "InstallFailedException", "ModelListException", "ProfileFolderException", "ProviderRefusedException", "ProviderStoppedException", "ProvidersException", "ReleaseSourceException", "SignInException", "SignOutException",
      "SettingUnavailableException", "TaskException", "ToolsUnavailableException", "UnsupportedVersionException",
      "ArchiveUnpacker", "ClaudeInstaller", "CodexInstaller", "CopilotInstaller", "GrokInstaller", "GrokReleaseTarget", "FoundProgramInstallation", "InstallRename", "InstallStaging", "NpmFoundInstallation", "NpmGlobalPackage", "NpmOutput", "ReleaseDownload", "ReleaseRequest", "UpdateHints",
      "ReleaseFile"
    ];

    Assert.areEqual([...expected].sort().join(","), Object.keys(api).sort().join(","));
  }
}
