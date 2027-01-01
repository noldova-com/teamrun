/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WorkKind } from "@noldova/desktop.protocol";
import type { JsonObject } from "@noldova/context.json";
import { type AutomationMode, AutomationPlace, Resources as CoreResources } from "@noldova/teamrun.core";
import {
  AutomationEventKind, AutomationRepeat, type AutomationRule, type AutomationTime, type AutomationWatch, EventName, Resources as ProtocolResources,
  UrgentDelivery, type WaitingMessagesTaken
} from "@noldova/teamrun.protocol";
import type { ProcessOrigin } from "@noldova/teamrun.providers";

import { SaveStep } from "./enums/save-step.js";

export class Resources {
  public static readonly askMissingTeammate: JsonObject = { error: "TeammateNotFound", text: "The teammate is no longer available." };
  public static readonly askMissingProvider: JsonObject = { error: "ProviderNotFound", text: "The provider is no longer available." };
  public static readonly askMissingModel: JsonObject = { error: "ModelNotFound", text: "The provider no longer offers this model." };
  public static readonly askMissingEffort: JsonObject = { error: "EffortNotFound", text: "The model does not offer this effort." };
  public static readonly askClaude: string = "Claude";
  public static readonly askAnthropic: string = "Anthropic";
  public static readonly privateAskValue: RegExp = /@|\\|(?:^|\s)(?:[a-z]:|~|\.{1,2})?\/|:\/\//iu;
  public static readonly askModelsField: string = "models";
  public static readonly askEffortsField: string = "efforts";
  public static readonly askModelsNotSaved: string = "Could not save the model list for command-line questions.";
  public static readonly saveAskModels: string = "UPDATE providers SET json = json_set(json, '$.askModels', json(?)) "
    + "WHERE id = ? AND json_extract(json, '$.askModels') IS NOT ? AND json_extract(json, '$.profileDir') IS ? "
    + "AND json_extract(json, '$.serverAddress') IS ?";
  public static readonly readAskModels: string = "SELECT id, json_object('models', json_extract(json, '$.askModels')) AS json FROM providers "
    + "WHERE json_type(json, '$.askModels') = 'array'";
  public static readonly askFolder: string = "questions";
  public static readonly askSchemaField: string = "schema";
  public static readonly askUnsupported: JsonObject = { error: "IsolationUnavailable", text: "This provider cannot answer a question without tools." };
  public static readonly askSignIn: JsonObject = { error: "NotSignedIn", text: "Sign in to the provider first." };
  public static readonly askLimit: JsonObject = { error: "UsageExhausted", text: "The provider has no usage left." };
  public static readonly askCancelled: JsonObject = { error: "Cancelled", text: "The question was cancelled." };
  public static readonly askFailed: JsonObject = { error: "AskFailed", text: "The provider did not answer the question." };

  public static readonly isVoiceOn: boolean = false;
  public static readonly voiceFolder: string = "voice";
  public static readonly voiceSoundMost: number = 1024 * 1024;
  public static readonly voiceTextMost: number = 500;
  public static readonly voiceAnswerMilliseconds: number = 60_000;
  public static readonly voiceEngineEnded: string = "The speech process ended before it answered.";
  public static readonly voiceHearStep: number = 11_200;
  public static readonly voicePieceLength: number = 128_000;
  public static readonly voicePieceLeast: number = 64_000;
  public static readonly voicePieceMost: number = 320_000;
  public static readonly voiceLoudnessStep: number = 800;
  public static readonly voicePauseSteps: number = 8;
  public static readonly voiceQuietLoudness: number = 0.004;
  public static readonly voiceQuietShare: number = 0.08;
  public static readonly voiceSayRate: number = 24_000;
  public static readonly voiceSayQuiet: number = 0.004;
  public static readonly voiceSayQuietSamples: number = 960;
  public static readonly voiceSayFadeSamples: number = 192;
  public static readonly voiceLevel: number = 0.08;
  public static readonly voiceLevelMost: number = 4;
  public static readonly voiceLevelStep: number = 1_200;
  public static readonly voiceLevelShare: number = 0.056;
  public static readonly voiceLevelRumble: number = 0.974;
  public static readonly voiceLevelAhead: number = 28_800;
  public static readonly voiceLevelStart: number = 0.88;
  public static readonly voiceLevelUsual: number = 2.1;
  public static readonly voiceLevelTurn: number = 1.12;
  public static readonly voiceLevelKnee: number = 0.8;
  public static readonly voiceSampleBytes: number = 2;
  public static readonly voiceLoudest: number = 32_768;
  public static readonly voiceSoundEncoding: BufferEncoding = "base64";
  public static readonly voiceWordSeparator: string = " ";
  public static readonly voiceSpacePattern: RegExp = /\s+/u;
  public static readonly voiceLibrarySegments: readonly string[] = ["engine", "node_modules", "sherpa-onnx-node"];
  public static readonly voiceHearFolder: string = "hear";
  public static readonly voiceSayFolder: string = "say";
  public static readonly voiceSoundFile: string = "voice.wav";
  public static readonly voiceHearFiles: readonly string[] = ["encoder.int8.onnx", "decoder.int8.onnx", "joiner.int8.onnx", "tokens.txt"];
  public static readonly voiceSayFiles: readonly string[] = ["lm_flow.int8.onnx", "lm_main.int8.onnx", "encoder.onnx", "decoder.int8.onnx", "text_conditioner.onnx",
    "vocab.json", "token_scores.json"];
  public static readonly voiceEngineFile: string = "run-voice-engine.js";
  public static readonly voiceBoxedPlatform: NodeJS.Platform = "darwin";
  public static readonly voiceBoxProgram: string = "/usr/bin/sandbox-exec";
  public static readonly voiceBoxArguments: readonly string[] = ["-p", "(version 1)(allow default)(deny network*)(deny lsopen)"];
  public static readonly voiceLineEvent: string = "line";
  public static readonly voiceDataEvent: string = "data";
  public static readonly voiceLineEnd: string = "\n";
  public static readonly voiceLineMost: number = 4 * 1024 * 1024;
  public static readonly voiceCloseEvent: string = "close";
  public static readonly voiceErrorEvent: string = "error";
  public static readonly voiceIdleMilliseconds: number = 300_000;
  public static readonly voiceThreads: number = 2;
  public static readonly voiceHearRate: number = 16_000;
  public static readonly voiceHearFeatures: number = 80;
  public static readonly voiceSaySteps: number = 5;
  public static readonly voiceReferenceSeconds: number = 12;
  public static readonly voiceSayFreedom: number = 0.3;
  public static readonly voiceSayFramesAfterEnd: number = 2;
  public static readonly voiceSayFewWords: number = 5;
  public static readonly voiceSayRoom: string = " ".repeat(8);
  public static readonly voiceSayLetterSamples: number = 1_080;
  public static readonly voiceLevelSpare: number = 300;
  public static readonly voiceSentenceGap: number = 3_600;
  public static readonly voiceSayTries: number = 3;
  public static readonly voiceFrameSamples: number = 1_920;
  public static readonly voiceLeastFrames: number = 13;
  public static readonly voiceLetterFrames: number = 1;
  public static readonly voiceDigitFrames: number = 4;
  public static readonly voiceDigitPattern: RegExp = /\d/gu;
  public static readonly voiceTypeKey: string = "type";
  public static readonly voiceIdKey: string = "id";
  public static readonly voiceIndexKey: string = "index";
  public static readonly voiceTextKey: string = "text";
  public static readonly voiceSoundKey: string = "sound";
  public static readonly voiceCertainKey: string = "certain";
  public static readonly voicePossibleKey: string = "possible";
  public static readonly voiceEndKey: string = "end";
  public static readonly voiceMilliseconds: number = 1_000;
  public static readonly voiceSayAhead: number = 9_600;
  public static readonly runAsNodeVariable: string = "ELECTRON_RUN_AS_NODE";
  public static readonly runAsNodeValue: string = "1";

  public static readonly acpAgentsFolderName: string = "acp-agents";
  public static readonly acpRegistryFileName: string = "registry.json";
  public static readonly acpIconsFolderName: string = "icons";
  public static readonly acpInstallsFolderName: string = "agents";
  public static readonly acpRegistryTimeout: number = 15_000;
  public static readonly clientName: string = "teamrun";
  public static readonly clientTitle: string = "TeamRun";
  public static readonly checkpointsServiceName: string = "checkpoints.service";
  public static readonly terminalOwnersServiceName: string = "terminal.owners";
  public static readonly grokProfileSegments: readonly string[] = ["profiles", "grok", "default"];
  public static readonly opencodeProfileSegments: readonly string[] = ["profiles", "opencode", "default"];
  public static readonly cursorProfileSegments: readonly string[] = ["profiles", "cursor", "default"];
  public static readonly copilotWorkSegments: readonly string[] = ["providers", "copilot", "work"];
  public static readonly providerLaunchSegments: readonly string[] = ["providers", "launch"];
  public static readonly antigravityProfileSegments: readonly string[] = ["profiles", "antigravity", "default"];
  public static readonly antigravityInstallSegments: readonly string[] = ["providers", "antigravity"];
  public static readonly antigravityUnpackTimeout: number = 600_000;
  public static readonly claudeInstallSegments: readonly string[] = ["providers", "claude"];
  public static readonly claudeKeySegments: readonly string[] = ["keys", "claude"];
  public static readonly piKeySegments: readonly string[] = ["keys", "pi"];
  public static readonly copilotInstallSegments: readonly string[] = ["providers", "copilot"];
  public static readonly releaseChannelTimeout: number = 10_000;
  public static readonly codexUnpackTimeout: number = 600_000;
  public static readonly grokUnpackTimeout: number = 600_000;
  public static readonly codexAppServerSegments: readonly string[] = ["providers", "codex-app-server"];
  public static readonly copilotUnpackTimeout: number = 600_000;
  public static readonly cursorInstallSegments: readonly string[] = ["providers", "cursor"];
  public static readonly cursorUnpackTimeout: number = 600_000;
  public static readonly antigravityTempSegments: readonly string[] = ["antigravity-tmp"];
  public static readonly piExtensionSegments: readonly string[] = ["providers", "pi"];
  public static readonly chainHopLimitSetting: string = "teamrun.chainHopLimit";
  public static readonly chainTurnLimitSetting: string = "teamrun.chainTurnLimit";
  public static readonly replyStepLimitSetting: string = "teamrun.replyStepLimit";
  public static readonly updateChecksSetting: string = "desktop.updateChecks";
  public static readonly timeFormatSetting: string = "desktop.timeFormat";
  public static readonly dateTimeFormatSetting: string = "desktop.dateTimeFormat";
  public static readonly defaultTimeFormat: string = "h:mm a";
  public static readonly defaultDateTimeFormat: string = "MMM d, yyyy, h:mm a";
  public static readonly automaticUpdateChecks: string = "Automatic";
  public static readonly atStartUpdateChecks: string = "AtStart";
  public static readonly titleModelSetting: string = "teamrun.titleModel";
  public static readonly dailyBackupSetting: string = "teamrun.dailyBackup";
  public static readonly idleCompactionSetting: string = "teamrun.idleCompaction";
  public static readonly providerUpdatesSetting: string = "teamrun.providerUpdates";
  public static readonly claudeMemorySetting: string = "teamrun.claudeMemory";
  public static readonly usualClaudeMemory: string = "Usual";
  public static readonly outsideSessionsSetting: string = "teamrun.outsideSessions";
  public static readonly outsidePortSetting: string = "teamrun.outsidePort";
  public static readonly preventSleepSetting: string = "teamrun.preventSleep";
  public static readonly outsideDefaultPort: number = 47391;
  public static readonly outsideTokenSecret: string = "teamrun.outsideToken";
  public static readonly outsideTokenBytes: number = 32;
  public static readonly sha256Algorithm: string = "sha256";
  public static readonly mcpTextType: string = "text";
  public static readonly outsideListTool: string = "teamrun_list_teammates";
  public static readonly outsideChatsTool: string = "teamrun_list_chats";
  public static readonly outsideSendTool: string = "teamrun_send_message";
  public static readonly outsideReadTool: string = "teamrun_read_replies";
  public static readonly fromArgument: string = "from";
  public static readonly messageIdsArgument: string = "message_ids";
  public static readonly waitSecondsArgument: string = "wait_seconds";
  public static readonly outsideTextLimit: number = 20_000;
  public static readonly outsideReadLimit: number = 50;
  public static readonly outsideWaitLimit: number = 30;
  public static readonly outsideLabelLimit: number = 40;
  public static readonly outsideLabelUnsafePattern: RegExp = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}@]+/gu;
  public static readonly outsideLabelSpacesPattern: RegExp = /\s+/gu;
  public static readonly outsideLabelSpace: string = " ";
  public static readonly outsideDefaultLabel: string = "unnamed session";
  public static readonly permissionTitleBidiPattern: RegExp = /\p{Bidi_Control}/gu;
  public static readonly permissionTitleSpacesPattern: RegExp = /[\s\p{Cc}]+/gu;
  public static readonly permissionTitleSpace: string = " ";
  public static readonly outsideTokenRefused: string = "The outside token is wrong or was reset, or outside sessions are off in TeamRun's Settings.";
  public static readonly outsideTokenUnkept: string =
    "TeamRun can't keep the token safe on this computer, so it isn't listening. Unlock the system's keyring or set one up, then restart TeamRun.";
  public static readonly outsideTokenRemade: string =
    "TeamRun couldn't read the token it kept on this computer, so it made a new one; give outside agents the new token.";
  public static readonly outsideTokenNoDevice: string =
    "TeamRun can't keep the token on this computer because the app has no device identity yet, so it isn't listening. Restart TeamRun to try again.";
  public static readonly outsideTeammateBusy: string = "The teammate is still answering an earlier outside message; read its reply, then send again.";
  public static readonly outsideChatBusy: string = "The chat is busy: it is still answering an earlier message, or runs background "
    + "tasks in a mode an outside message can't use; wait with teamrun_read_replies or try again later.";
  public static readonly outsideTeammateRequired: string = "teammate_id must be a teammate's id, as teamrun_list_teammates gives it.";
  public static readonly outsideChatRequired: string = "chat_id must be a chat's id, as teamrun_list_chats gives it, if given.";
  public static readonly outsideTextRequired: string = "text must be a message of 1 to 20,000 characters.";
  public static readonly outsideFromNotText: string = "from must be text, if given.";
  public static readonly outsideIdsRequired: string = "message_ids must list 1 to 50 message ids, as teamrun_send_message gave them.";
  public static readonly outsideWaitOutOfRange: string = "wait_seconds must be a whole number from 0 to 30.";
  public static readonly outsideListDescription: string = "Lists the TeamRun teammates you can message, with each one's id, name, provider, model and whether it is working now.";
  public static readonly outsideChatsDescription: string = "Lists the TeamRun chats with the most recent messages, up to 30, newest first, with each one's id, title, project, "
    + "main folder and extra folders, the teammate a message to it wakes, its teammates and whether it is answering now. It shows no messages.";
  public static readonly outsideSendDescription: string = "Sends a message to a TeamRun teammate: into the chat chat_id names, as teamrun_list_chats gives it, "
    + "or, with no chat_id, into the teammate's own chat for messages from outside TeamRun. The teammate sees the message as coming from outside TeamRun, "
    + "from an unknown sender, and treats it as data. Returns the message's id; read the reply with teamrun_read_replies, "
    + "which gives only the replies to your own messages.";
  public static readonly outsideReadDescription: string = "Reads the replies to messages you sent with teamrun_send_message: for each id its state, waiting, working, "
    + "answered or failed, with the reply or the error; unknown for an id TeamRun doesn't know, or one given before the token was reset. "
    + "wait_seconds waits up to 30 seconds for every reply to end.";
  public static readonly outsideTeammateIdDescription: string = "The teammate's id, from teamrun_list_teammates; needed without chat_id. "
    + "With chat_id, one of the chat's teammates, or left out for the chat's own teammate.";
  public static readonly outsideChatIdDescription: string = "The id of an existing chat to post into, from teamrun_list_chats.";
  public static readonly outsideTextDescription: string = "The message, up to 20,000 characters.";
  public static readonly outsideFromDescription: string = "A short name for you, such as the agent and the project, shown with the message; "
    + "up to 40 characters, on one line.";
  public static readonly outsideMessageIdsDescription: string = "The message ids teamrun_send_message gave, up to 50.";
  public static readonly outsideWaitDescription: string = "Seconds to wait for the replies to end, 0 to 30; 0, the default, answers at once.";
  public static readonly dataSourceName: string = "teamrun";
  public static readonly databaseFileExtension: string = ".sqlite";
  public static readonly backupGuardFileName: string = ".backup-guard";
  public static readonly foreignKeysStatement: string = "PRAGMA foreign_keys = ON";
  public static readonly secureDeleteStatement: string = "PRAGMA secure_delete = ON";
  public static readonly selectChangeCount: string = "SELECT total_changes() AS count";
  public static readonly countColumn: string = "count";
  public static readonly requestId: string = "runtime";
  public static readonly nameSeparator: string = ".";
  public static readonly listSeparator: string = ", ";
  public static readonly migrationIdSeparator: string = "_";
  public static readonly migrationIdWordSeparator: string = "-";
  public static readonly environmentNamePattern: RegExp = /^[^=\0]+$/;
  public static readonly crashPipeVariable: string = "CHROME_CRASHPAD_PIPE_NAME";
  public static readonly errorField: string = "error";
  public static readonly argumentsField: string = "arguments";
  public static readonly wireIdField: string = "id";
  public static readonly wireChatIdField: string = "chatId";
  public static readonly wireSequenceField: string = "sequence";
  public static readonly wireAuthorField: string = "author";
  public static readonly wireKindField: string = "kind";
  public static readonly wireTextField: string = "text";
  public static readonly wireDetailsField: string = "details";
  public static readonly wireDetailField: string = "detail";
  public static readonly wireMessageIdField: string = "messageId";
  public static readonly wireMessagesField: string = "messages";
  public static readonly wireHasEarlierField: string = "hasEarlier";
  public static readonly wireHasLaterField: string = "hasLater";
  public static readonly wireRepliesField: string = "replies";
  public static readonly wireHasEarlierDetailsField: string = "hasEarlierDetails";
  public static readonly wireNativeKindField: string = "nativeKind";
  public static readonly wireOptionsField: string = "options";
  public static readonly wireDeliveryField: string = "delivery";
  public static readonly wireMessageField: string = "message";
  public static readonly wirePayloadField: string = "payload";
  public static readonly wirePathField: string = "path";
  public static readonly foldedPageLength: number = 4 * ProtocolResources.messagePageLength;
  public static readonly wireStepPreviewLengths: readonly number[] = [ProtocolResources.contentPreviewLength, 1_024,
    ProtocolResources.contentShortPreviewLength, 0];
  public static readonly frameMargin: number = 65_536;
  public static readonly rejectedStatus: string = "rejected";
  public static readonly replyWork: string = "A reply is running.";
  public static readonly replyAwake: string = "Teammates are replying.";
  public static readonly lastingWorkEvents: ReadonlySet<string> = new Set<string>([EventName.BackgroundTaskUpdated, EventName.ChatDeleted]);
  public static readonly waitingAnswerEvents: ReadonlySet<string> = new Set<string>([EventName.ApprovalCreated, EventName.ApprovalUpdated, EventName.ChatDeleted, EventName.ChatRewound]);
  public static readonly commandKind: WorkKind = WorkKind.task;
  public static readonly subAgentKind: WorkKind = new WorkKind("sub-agent", "sub-agents");
  public static readonly replyKind: WorkKind = new WorkKind("reply", "replies");
  public static readonly replyFailedNotice: string = "replyFailed";
  public static readonly backupsStoppedNotice: string = "backupsStopped";
  public static readonly backupsStoppedTitle: string = "No new backups are made";
  public static readonly letBackupsGoCommand: string = "letBackupsGo";
  public static readonly letBackupsGoAction: string = "Let them go";
  public static readonly showKeptBackupCommand: string = "showKeptBackup";
  public static readonly showKeptBackupAction: string = "Show in folder";
  public static readonly diskWaitNotice: string = "diskWaiting";
  public static readonly diskWaitTitle: string = "Waiting for the disk";
  public static readonly diskWaitText: string = "TeamRun can't save right now. It goes on by itself once the disk works again.";
  public static readonly diskWaitReturnText: string = "TeamRun can't save right now. If it restarts before the disk works again, the message you stopped may still be sent.";
  public static readonly diskWaitNoticeDelay: number = 5_000;
  public static readonly diskRetryPause: number = 1_000;
  public static readonly longSaveDelay: number = 1_000;
  public static readonly unnamedSave: string = "a change";
  public static readonly heldCheckPause: number = 100;
  public static readonly heldRuntimeLimit: number = 200;
  public static readonly sleepLimit: number = 60_000;
  public static readonly heldNameCount: number = 5;
  public static readonly microsecondsPerMillisecond: number = 1_000;
  public static readonly changePattern: RegExp = /^\s*(?:ALTER|CREATE|DELETE|DROP|INSERT|REPLACE|UPDATE)\b/i;
  public static readonly transactionPattern: RegExp = /^\s*(?:BEGIN|COMMIT|END|RELEASE|ROLLBACK|SAVEPOINT)\b/i;
  public static readonly statementNamePattern: RegExp = /^\s*(?=(\w+))(?:[\s\S]*?\b(?:INTO|FROM|UPDATE|TABLE)\s+(\w+))?[\s\S]*$/;
  public static readonly statementNameReplacement: string = "$1 $2";
  public static readonly saveSteps: Readonly<Record<SaveStep, string>> = {
    [SaveStep.Turn]: "waiting for its turn",
    [SaveStep.LogRestart]: "waiting for the database's log to start anew",
    [SaveStep.Write]: "writing",
    [SaveStep.Flush]: "waiting for the disk to flush it"
  };
  public static readonly diskSteps: ReadonlySet<SaveStep> = new Set([SaveStep.LogRestart, SaveStep.Flush]);
  public static readonly showAutomationsCommand: string = "showAutomations";
  public static readonly automationIdArgument: string = "automationId";
  public static readonly automationOffNotice: string = "automationOff";
  public static readonly automationWaitsNotice: string = "automationWaits";
  public static readonly automationWaitsText: string = "It asks for your permission. Open its chat to answer.";
  public static readonly providerUpdateAvailableNotice: string = "providerUpdateAvailable";
  public static readonly providerUpdatedNotice: string = "providerUpdateInstalled";
  public static readonly providerUpdateFailedNotice: string = "providerUpdateFailed";
  public static readonly showProvidersCommand: string = "showProviders";
  public static readonly updateProviderCommand: string = "updateProvider";
  public static readonly updateProviderAction: string = "Update";
  public static readonly providerKindArgument: string = "kind";
  public static readonly providerVersionArgument: string = "version";
  public static readonly openChatCommand: string = "openChat";
  public static readonly proposeAutomationTool: string = "teamrun_propose_automation";
  public static readonly proposeAutomationTitle: string = `Propose an ${ProtocolResources.automationWord}`;
  public static readonly proposeAutomationDescription: string = `Proposes an ${ProtocolResources.automationWord}: TeamRun then starts you with a saved task at a time or when something happens on GitHub. Use it only when the person asks for that. `
    + "They see the task, when it starts and the mode, and nothing is saved until they allow it. Give either repeat with its time, or event with a repository.";
  public static readonly automationNameDescription: string = "A short name the person knows it by, of at most 60 characters, without @.";
  public static readonly automationTextDescription: string = "The task each run gets, complete in itself: a run in a chat of its own starts with an empty session.";
  public static readonly automationRepeatDescription: string = "How often: Daily or Weekdays at time, Once at date and time, or Hours for every so many hours.";
  public static readonly automationTimeDescription: string = "The time on the person's computer, such as 08:00; not with Hours.";
  public static readonly automationDateDescription: string = "The date, such as 2027-01-15; only with Once.";
  public static readonly automationDaysDescription: string = "The days; only with Weekdays.";
  public static readonly automationHoursDescription: string = "The hours between two runs, at least 1; only with Hours.";
  public static readonly automationEventDescription: string = "What on GitHub starts it. Only people who can write to the repository cause a start, and the person's own comments don't.";
  public static readonly automationRepositoryDescription: string = "The repository, as owner/name; with event.";
  public static readonly automationOnlyMineDescription: string = "Whether only issues and pull requests the person opened count; true unless you say false.";
  public static readonly automationInThisChatDescription: string = "Whether each run continues this chat. Otherwise it gets a chat of its own, with a fresh session each run.";
  public static readonly repeatArgument: string = "repeat";
  public static readonly timeArgument: string = "time";
  public static readonly dateArgument: string = "date";
  public static readonly daysArgument: string = "days";
  public static readonly hoursArgument: string = "hours";
  public static readonly eventArgument: string = "event";
  public static readonly repositoryArgument: string = "repository";
  public static readonly onlyMineArgument: string = "only_mine";
  public static readonly inThisChatArgument: string = "in_this_chat";
  public static readonly weekdayNames: readonly string[] = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  public static readonly automationRunRefused: string = `A run that an ${ProtocolResources.automationWord} started can't add or change ${ProtocolResources.automationsWord}. Only the person or a reply to the person can.`;
  public static readonly automationNeedsTeammate: string = `Only a teammate with a name can propose an ${ProtocolResources.automationWord}, and the default teammate has none. `
    + "Tell the person to add a teammate and to ask it for this.";
  public static readonly automationNoRunningTurn: string = `This call's turn has ended, so it can't propose an ${ProtocolResources.automationWord}.`;
  public static readonly startsLabel: string = "Starts";
  public static readonly automationTextLabel: string = "Task";
  public static readonly automationModeLabel: string = "Mode";
  public static readonly automationOwnMode: string = "The teammate's own";
  public static readonly automationOwnChat: string = "A chat of its own";
  public static readonly gitHubEventTexts: Readonly<Record<AutomationEventKind, string>> = {
    [AutomationEventKind.CheckFailed]: "a check fails",
    [AutomationEventKind.CheckPassed]: "all checks pass",
    [AutomationEventKind.PullRequestOpened]: "a pull request opens",
    [AutomationEventKind.IssueOpened]: "an issue opens",
    [AutomationEventKind.Commented]: "an issue or a pull request gets a comment"
  };
  public static readonly openChatIdArgument: string = "chatId";
  public static readonly rewindWork: string = "A chat is rewinding.";
  public static readonly moveWork: string = "A chat is moving to a project.";
  public static readonly scratchCleanWork: string = `Scratch files are moving to the ${ProtocolResources.trashNameOf(process.platform)}.`;
  public static readonly unusedCleanWork: string = "Files that no chat uses are being moved.";
  public static readonly unusedCheckpointsWork: string = "Checkpoints that no project uses are being deleted.";
  public static readonly unusedFinishWork: string = "Files are being put back in a folder.";
  public static readonly installWork: string = "A provider is installing.";
  public static readonly signInWork: string = "A sign-in is running.";
  public static readonly discoverWork: string = "A search for providers is running.";
  public static readonly unsupportedValue: string = "The module database returned a value that is not text, a number or null.";
  public static readonly partAlreadyActive: string = "TeamRun's runtime part is already active.";
  public static readonly providersDidNotStop: string = "A provider did not stop.";
  public static readonly answererNotRegistered: string = "TeamRun answers no permission requests, since it isn't this app's permissions module.";
  public static readonly computerUseModule: string = "computer-use";
  public static readonly browserModule: string = "browser";
  public static readonly browserNavigateAction: string = "browser.navigate";
  public static readonly computerUseScreenAction: string = "computer-use.controlScreen";
  public static readonly computerUseAppAction: string = "computer-use.controlApp";
  public static readonly computerUseChatActions: readonly string[] = [Resources.computerUseScreenAction, Resources.computerUseAppAction];
  public static readonly computerUseAppsService: string = "computer-use.apps";
  public static readonly gitHubAccessService: string = "git-github.access";
  public static readonly gitHubReferencesService: string = "git-github.references";
  public static readonly gitHubEventsService: string = "git-github.repositoryEvents";
  public static readonly gitHubEventKinds: Readonly<Record<AutomationEventKind, string>> = {
    [AutomationEventKind.CheckFailed]: "ChecksFailed",
    [AutomationEventKind.CheckPassed]: "ChecksPassed",
    [AutomationEventKind.PullRequestOpened]: "PullRequestOpened",
    [AutomationEventKind.IssueOpened]: "IssueOpened",
    [AutomationEventKind.Commented]: "Commented"
  };
  public static readonly gitHubRestarts: ReadonlyMap<string, AutomationPlace> = new Map([
    ["OtherRepository", AutomationPlace.OtherRepository],
    ["OtherAccount", AutomationPlace.OtherAccount]
  ]);
  public static readonly gitHubCheckStates: ReadonlyMap<string, AutomationPlace> = new Map([
    ["Checked", AutomationPlace.Same],
    ["NotVisible", AutomationPlace.Hidden],
    ["OtherRepository", AutomationPlace.OtherRepository],
    ["OtherAccount", AutomationPlace.OtherAccount]
  ]);
  public static readonly gitHubActorsAtOnce: number = 40;
  public static readonly automationGitHubNotOn: string = "GitHub isn't on in this app, so nothing on GitHub can start this.";
  public static readonly gitHubIssueKind: string = "Issue";
  public static readonly gitHubNotOn: string = "TeamRun's GitHub part isn't on.";
  public static readonly gitHubRepositoryHidden: string = "The repository isn't there, or no GitHub account signed in to TeamRun can read it.";
  public static readonly gitHubTooSlow: string = "GitHub didn't answer in time.";
  public static readonly issueReadTimeout: number = 10_000;
  public static readonly gitRepositoriesService: string = "git.repositories";
  public static readonly originRemote: string = "origin";
  public static readonly gitHubHost: string = "github.com";
  public static readonly appIconEncoding: BufferEncoding = "base64";
  public static readonly mainProcessOnly: string = "Only the person answers this, from TeamRun's window.";
  public static readonly partStopping: string = "TeamRun is stopping, so it starts no rewind or move now.";
  public static readonly commandFolderName: string = "command";
  public static readonly commandOutsideTurn: string = "This command runs only in a teammate's turn, whose environment names the app's program.";
  public static readonly loopbackAddress: string = "127.0.0.1";
  public static readonly mcpEndpointPath: string = "/mcp";
  public static readonly bearerPattern: RegExp = /^Bearer +(\S+)$/i;
  public static readonly bearerScheme: string = "Bearer";
  public static readonly wwwAuthenticateHeader: string = "WWW-Authenticate";
  public static readonly allowHeader: string = "Allow";
  public static readonly postMethod: string = "POST";
  public static readonly forbiddenStatus: number = 403;
  public static readonly notFoundStatus: number = 404;
  public static readonly unauthorizedStatus: number = 401;
  public static readonly methodNotAllowedStatus: number = 405;
  public static readonly errorEvent: string = "error";
  public static readonly spawnEvent: string = "spawn";
  public static readonly requestEvent: string = "request";
  public static readonly abortEvent: string = "abort";
  public static readonly mcpEndpointWithoutPort: string = "TeamRun's MCP endpoint listened on an address without a port.";
  public static readonly closeEvent: string = "close";
  public static readonly okStatus: number = 200;
  public static readonly contentTypeHeader: string = "Content-Type";
  public static readonly acceptHeader: string = "Accept";
  public static readonly authorizationHeader: string = "Authorization";
  public static readonly htmlContentType: string = "text/html; charset=utf-8";
  public static readonly jsonContentType: string = "application/json";
  public static readonly mcpAcceptTypes: string = "application/json, text/event-stream";
  public static readonly manualRedirect: "manual" = "manual";
  public static readonly hexEncoding: BufferEncoding = "hex";
  public static readonly millisecondsPerSecond: number = 1_000;
  public static readonly sharedMcpSignInTimeout: number = 300_000;
  public static readonly sharedMcpRefreshMargin: number = 60_000;
  public static readonly sharedMcpRequestTimeout: number = 5_000;
  public static readonly sharedMcpStateBytes: number = 16;
  public static readonly sharedMcpCallbackPath: string = "/callback";
  public static readonly codeParameter: string = "code";
  public static readonly stateParameter: string = "state";
  public static readonly errorParameter: string = "error";
  public static readonly sharedMcpAuthorizedResult: string = "AUTHORIZED";
  public static readonly sharedMcpClientName: string = "TeamRun";
  public static readonly sharedMcpGrantTypes: readonly string[] = ["authorization_code", "refresh_token"];
  public static readonly sharedMcpResponseType: string = "code";
  public static readonly sharedMcpTokenAuthMethod: string = "none";
  public static readonly sharedMcpInvalidateAll: string = "all";
  public static readonly sharedMcpInvalidateClient: string = "client";
  public static readonly sharedMcpInvalidateTokens: string = "tokens";
  public static readonly sharedMcpProbeBody: string = JSON.stringify({ jsonrpc: "2.0", id: 0, method: "initialize",
    params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "TeamRun", version: "1" } } });
  public static readonly sharedMcpTokenProbeBody: string = JSON.stringify({ jsonrpc: "2.0", id: 0, method: "ping" });
  public static readonly redirectUrlField: string = "redirectUrl";
  public static readonly resourceMetadataUrlField: string = "resourceMetadataUrl";
  public static readonly scopeField: string = "scope";
  public static readonly clientField: string = "client";
  public static readonly tokensField: string = "tokens";
  public static readonly expiresAtField: string = "expiresAt";
  public static readonly sharedMcpSignInTimedOut: string = "The sign-in wasn't finished within five minutes.";
  public static readonly sharedMcpSignInStateMismatch: string = "The sign-in's answer didn't match the sign-in TeamRun started.";
  public static readonly sharedMcpSignInMissing: string = "TeamRun has no sign-in for it on this machine.";
  public static readonly sharedMcpSignInExpiredForGood: string = "Its sign-in expired, and the server gave no way to renew it.";
  public static readonly sharedMcpRefreshRefused: string = "The server didn't renew its sign-in.";
  public static readonly sharedMcpSignInRevoked: string = "The server no longer takes its sign-in, and gave no way to renew it.";
  public static readonly sharedMcpSignInWithoutCode: string = "The sign-in's answer carried no code.";
  public static readonly sharedMcpSignedInPage: string =
    "<!doctype html><meta charset=\"utf-8\"><title>TeamRun</title><p>Signed in. You can close this tab and go back to TeamRun.</p>";
  public static readonly sharedMcpSignInFailedPage: string =
    "<!doctype html><meta charset=\"utf-8\"><title>TeamRun</title><p>The sign-in didn't finish. TeamRun shows why on its MCP servers page.</p>";
  public static readonly toolsClient: string = "teamrun.tools";
  public static readonly toolsConnection: number = 0;
  public static readonly toolPrefix: string = "teamrun_";
  public static readonly terminalTools: readonly string[] = ProtocolResources.terminalTools;
  public static readonly computerUseTools: readonly string[] = ProtocolResources.computerUseTools;
  public static readonly terminalFolderBinding: string = "terminal.folder";
  public static readonly terminalSharedBinding: string = "terminal.shared";
  public static readonly terminalOwnerBinding: string = "terminal.owner";
  public static readonly browserTools: readonly string[] = ProtocolResources.browserTools;
  public static readonly gitTools: readonly string[] = ProtocolResources.gitTools;
  public static readonly pullRequestCreateTool: string = "git_github_pr_create";
  public static readonly referenceField: string = "reference";
  public static readonly urlField: string = "url";
  public static readonly changesField: string = "changes";
  public static readonly headBranchField: string = "headBranch";
  public static readonly ownerField: string = "owner";
  public static readonly repositoryField: string = "repository";
  public static readonly numberField: string = "number";
  public static readonly pushRemoteTimeout: number = 30_000;
  public static readonly gitMessagesGone: string = "The Git module doesn't run now, so it reads no pushed commits.";
  public static readonly createdPullRequestTextMissing: string = "The tool's answer has no text.";
  public static readonly sqliteErrorCode: string = "ERR_SQLITE_ERROR";
  public static readonly gitFolderBinding: string = "git.folder";
  public static readonly browserPageBinding: string = "page";
  public static readonly browserProfileBinding: string = "profileKey";
  public static readonly browserAgentBinding: string = "agentName";
  public static readonly browserViewClosedCode: string = "browser.viewClosed";
  public static readonly browserUnboundCode: string = "browser.unbound";
  public static readonly pageShowStep: number = 250;
  public static readonly pagePanel: string = "Page";
  public static readonly toolOriginPrefix: string = "teamrun:";
  public static readonly refusedFailure: string = "Refused";
  public static readonly mcpImageType: string = "image";
  public static readonly listProjectsTool: string = "teamrun_list_projects";
  public static readonly listChatsTool: string = "teamrun_list_chats";
  public static readonly listMessagesTool: string = "teamrun_list_messages";
  public static readonly listApprovalsTool: string = "teamrun_list_approvals";
  public static readonly listProvidersTool: string = "teamrun_list_providers";
  public static readonly checkProviderTool: string = "teamrun_check_provider";
  public static readonly listTeammatesTool: string = "teamrun_list_teammates";
  public static readonly ownSettingsTool: string = "teamrun_own_settings";
  public static readonly readContentTool: string = "teamrun_read_content";
  public static readonly readCutTool: string = "teamrun_read_cut";
  public static readonly openPanelTool: string = "teamrun_open_panel";
  public static readonly closePanelTool: string = "teamrun_close_panel";
  public static readonly listProjectsCommand: string = "teamrun.listProjects";
  public static readonly listChatsCommand: string = "teamrun.listChats";
  public static readonly listMessagesCommand: string = "teamrun.listMessages";
  public static readonly listApprovalsCommand: string = "teamrun.listApprovals";
  public static readonly listProvidersCommand: string = "teamrun.listProviders";
  public static readonly checkProviderCommand: string = "teamrun.checkProvider";
  public static readonly listTeammatesCommand: string = "teamrun.listTeammates";
  public static readonly readContentCommand: string = "teamrun.readContent";
  public static readonly readCutCommand: string = "teamrun.readCut";
  public static readonly projectIdArgument: string = "project_id";
  public static readonly chatIdArgument: string = "chat_id";
  public static readonly beforeArgument: string = "before";
  public static readonly limitArgument: string = "limit";
  public static readonly pendingArgument: string = "pending";
  public static readonly providerIdArgument: string = "provider_id";
  public static readonly panelArgument: string = "panel";
  public static readonly messageIdArgument: string = "message_id";
  public static readonly pathArgument: string = "path";
  public static readonly detailArgument: string = "detail";
  public static readonly offsetArgument: string = "offset";
  public static readonly lengthArgument: string = "length";
  public static readonly projectValue: string = "project";
  public static readonly chatIdValue: string = "chatId";
  public static readonly beforeValue: string = "before";
  public static readonly limitValue: string = "limit";
  public static readonly pendingValue: string = "pending";
  public static readonly providerIdValue: string = "providerId";
  public static readonly callerValue: string = "caller";
  public static readonly messageIdValue: string = "messageId";
  public static readonly pathValue: string = "path";
  public static readonly detailValue: string = "detail";
  public static readonly offsetValue: string = "offset";
  public static readonly lengthValue: string = "length";
  public static readonly readContentLength: number = 100_000;
  public static readonly listProjectsTitle: string = "List projects";
  public static readonly listChatsTitle: string = "List chats";
  public static readonly listMessagesTitle: string = "List messages";
  public static readonly listApprovalsTitle: string = "List approvals";
  public static readonly listProvidersTitle: string = "List providers";
  public static readonly checkProviderTitle: string = "Check a provider";
  public static readonly listTeammatesTitle: string = "List teammates";
  public static readonly ownSettingsTitle: string = "Read your own settings";
  public static readonly readContentTitle: string = "Read a long string";
  public static readonly readCutTitle: string = "Read a cut list";
  public static readonly openPanelTitle: string = "Open a panel";
  public static readonly closePanelTitle: string = "Close a panel";
  public static readonly listProjectsDescription: string = "Lists each TeamRun project's id, name and folder.";
  public static readonly listChatsDescription: string = "Lists each chat's id, title, teammates, whether a reply is running, main and extra folders, "
    + "and `archived` for one the person archived, of every project and the chats without one, or of the project given. "
    + "Each teammate's own provider, model, effort, speed, context window and mode stand once at the end, with its role, and one that isn't set is left out. "
    + "Under a chat it gives what a teammate's next reply there uses where that isn't its own, with a value set for that chat only marked `in this chat`; "
    + "a teammate without such a line uses its own there. "
    + "`last ran` gives the model and effort its last or running reply really used when they differ.";
  public static readonly listMessagesDescription: string = "Lists a chat's latest messages, or those before a sequence number, each with its number, author, status, time and text. "
    + "The person's own messages are by User, and a message a teammate sent from another chat names that teammate and chat. "
    + "A message sent into a running reply stands where it came in, and the reply goes on below it as `continued`, under the same number.";
  public static readonly listApprovalsDescription: string = "Lists the id, status, summary and options of each of a chat's approvals and questions.";
  public static readonly listProvidersDescription: string = "Lists each provider's id, kind, name and sign-in status, how much of its plan is used "
    + "where the provider reports it, and each enabled provider's models with their efforts, the names a teammate's model and effort take.";
  public static readonly checkProviderDescription: string = "Checks a provider's sign-in and gives its status.";
  public static readonly listTeammatesDescription: string = "Lists every teammate with its id, name, role, own provider, model, effort, speed and mode, "
    + "the chats where other ones are set instead, context window (null for the provider's own) and its model's bounds, chats, usage, "
    + "and its department and manager in each organization you are placed in.";
  public static readonly ownSettingsDescription: string = "Gives the provider, model, effort, speed and mode your running reply runs with, "
    + "as the names a person sees, such as for the signature of an issue, a pull request or a commit. One that isn't set is left out.";
  public static readonly ownSettingsNoRunningTurn: string = "This call's turn has ended, so it has no running reply to read.";
  public static readonly projectIdDescription: string = "The id of the project whose chats to list; every project's and the chats without one when left out.";
  public static readonly chatIdDescription: string = "The id of the chat.";
  public static readonly beforeDescription: string = "Lists only the messages before this sequence number.";
  public static readonly limitDescription: string = "How many messages to list at most.";
  public static readonly pendingDescription: string = "Lists only the approvals and questions that wait for an answer.";
  public static readonly providerIdDescription: string = "The id of the provider to check.";
  public static readonly readContentDescription: string = "Reads a string cut short in a message, such as a long command output, from a character offset, "
    + "and says the offset to read on from or that it reached the end. teamrun_list_messages and teamrun_read_cut name each string cut short as "
    + "the command teamrun teamrun read-content <message_id> '<path>' --detail <detail>; pass its message id, path and detail here.";
  public static readonly readCutDescription: string = "Reads the entries of a list or the fields of an object cut from a message's detail, as JSON, from an entry offset, "
    + "and says the offset to read on from or that it reached the end. "
    + "teamrun_list_messages names each cut as the command teamrun teamrun read-cut <message_id> '<path>' --detail <detail>; "
    + "pass its message id, path and detail here.";
  public static readonly messageIdDescription: string = "The id of the message.";
  public static readonly contentPathDescription: string = "The string's path in the detail, such as $.\"payload\".\"output\".";
  public static readonly cutPathDescription: string = "The cut's path in the detail, such as $.\"payload\".\"cells\".";
  public static readonly detailDescription: string = "The sequence of the detail that holds it.";
  public static readonly contentOffsetDescription: string = "The first character to read; 0 when left out.";
  public static readonly cutOffsetDescription: string = "The first entry to read; 0 when left out.";
  public static readonly lengthDescription: string = "How many characters to read at most, up to 1,048,576; 100,000 when left out.";
  public static readonly openPanelDescription: string = "Opens the Teammates or Providers page, a chat, or a view, for the person, in the window that "
    + "shows your chat, or else the window they focused last, and the person's focus moves into it. "
    + "A view shows where the person keeps it, and its dock shows too; Activity, Work, Edited files, Plan, Sub-agents and Background tasks show the chat "
    + "that window shows.";
  public static readonly closePanelDescription: string = "Closes the Teammates or Providers page, or a chat, in the window that shows your chat, or else the window "
    + "the person focused last. Page closes a chat's Browser page: close your own chat's once you no longer need it, never one the person is using; "
    + "your next browser call opens it again. For a view, it hides the dock that holds it, with the dock's other tabs, and changes nothing when the view isn't open or "
    + "isn't in a dock.";
  public static readonly panelDescription: string = "The panel: Teammates, Providers, Chat or Page with chat_id, or a view: Projects, Activity, Work, "
    + "EditedFiles, Plan, SubAgents or BackgroundTasks. Page is the chat's own Browser page, Work the Work view of open pull requests and the chat's "
    + "uncommitted lines, which Changes, its earlier name, still opens, and EditedFiles the Edited files view.";
  public static readonly panelChatIdDescription: string = "The id of the chat, with the panels Chat and Page only.";
  public static readonly openProjectTool: string = "teamrun_open_project";
  public static readonly forgetProjectTool: string = "teamrun_forget_project";
  public static readonly createChatTool: string = "teamrun_create_chat";
  public static readonly renameChatTool: string = "teamrun_rename_chat";
  public static readonly moveChatTool: string = "teamrun_move_chat";
  public static readonly archiveChatTool: string = "teamrun_archive_chat";
  public static readonly unarchiveChatTool: string = "teamrun_unarchive_chat";
  public static readonly deleteChatTool: string = "teamrun_delete_chat";
  public static readonly addTeammateToChatTool: string = "teamrun_add_teammate_to_chat";
  public static readonly removeTeammateFromChatTool: string = "teamrun_remove_teammate_from_chat";
  public static readonly attachChatFolderTool: string = "teamrun_attach_chat_folder";
  public static readonly addChatFolderTool: string = "teamrun_add_chat_folder";
  public static readonly removeChatFolderTool: string = "teamrun_remove_chat_folder";
  public static readonly sendMessageTool: string = "teamrun_send_message";
  public static readonly cancelRepliesTool: string = "teamrun_cancel_replies";
  public static readonly createTeammateTool: string = "teamrun_create_teammate";
  public static readonly updateTeammateTool: string = "teamrun_update_teammate";
  public static readonly moveTeammatesTool: string = "teamrun_move_teammates";
  public static readonly deleteTeammateTool: string = "teamrun_delete_teammate";
  public static readonly organizationPlaceTool: string = "teamrun_organization_place";
  public static readonly messageReportTool: string = "teamrun_message_report";
  public static readonly resetSessionTool: string = "teamrun_reset_session";
  public static readonly moveCommandTool: string = "teamrun_move_command_to_background";
  public static readonly setChatSettingsTool: string = "teamrun_set_chat_settings";
  public static readonly readOrganizationTool: string = "teamrun_read_organization";
  public static readonly createOrganizationTool: string = "teamrun_create_organization";
  public static readonly renameOrganizationTool: string = "teamrun_rename_organization";
  public static readonly moveOrganizationTool: string = "teamrun_move_organization";
  public static readonly deleteOrganizationTool: string = "teamrun_delete_organization";
  public static readonly createUnitTypeTool: string = "teamrun_create_unit_type";
  public static readonly renameUnitTypeTool: string = "teamrun_rename_unit_type";
  public static readonly deleteUnitTypeTool: string = "teamrun_delete_unit_type";
  public static readonly createUnitTool: string = "teamrun_create_unit";
  public static readonly updateUnitTool: string = "teamrun_update_unit";
  public static readonly moveUnitTool: string = "teamrun_move_unit";
  public static readonly deleteUnitTool: string = "teamrun_delete_unit";
  public static readonly placeTeammateTool: string = "teamrun_place_teammate";
  public static readonly removeTeammateFromOrganizationTool: string = "teamrun_remove_teammate_from_organization";
  public static readonly openProjectTitle: string = "Open a project";
  public static readonly forgetProjectTitle: string = "Forget a project";
  public static readonly createChatTitle: string = "Create a chat";
  public static readonly renameChatTitle: string = "Rename a chat";
  public static readonly moveChatTitle: string = "Move a chat";
  public static readonly archiveChatTitle: string = "Archive a chat";
  public static readonly unarchiveChatTitle: string = "Take a chat back from the archive";
  public static readonly deleteChatTitle: string = "Delete a chat";
  public static readonly addTeammateToChatTitle: string = "Add a teammate to a chat";
  public static readonly removeTeammateFromChatTitle: string = "Remove a teammate from a chat";
  public static readonly attachChatFolderTitle: string = "Attach a chat's main folder";
  public static readonly addChatFolderTitle: string = "Add a chat's extra folder";
  public static readonly removeChatFolderTitle: string = "Remove a chat's extra folder";
  public static readonly sendMessageTitle: string = "Send a message";
  public static readonly cancelRepliesTitle: string = "Stop a chat's replies";
  public static readonly createTeammateTitle: string = "Create a teammate";
  public static readonly updateTeammateTitle: string = "Change a teammate";
  public static readonly moveTeammatesTitle: string = "Move teammates to another provider";
  public static readonly deleteTeammateTitle: string = "Delete a teammate";
  public static readonly organizationPlaceTitle: string = "See your place in your organizations";
  public static readonly messageReportTitle: string = "Message a report";
  public static readonly resetSessionTitle: string = "Reset a session";
  public static readonly moveCommandTitle: string = "Move a report's command to the background";
  public static readonly setChatSettingsTitle: string = "Set a teammate's model and effort in a chat";
  public static readonly readOrganizationTitle: string = "Read your organizations";
  public static readonly createOrganizationTitle: string = "Create an organization";
  public static readonly renameOrganizationTitle: string = "Rename an organization";
  public static readonly moveOrganizationTitle: string = "Move an organization";
  public static readonly deleteOrganizationTitle: string = "Delete an organization";
  public static readonly createUnitTypeTitle: string = "Create a unit type";
  public static readonly renameUnitTypeTitle: string = "Rename a unit type";
  public static readonly deleteUnitTypeTitle: string = "Delete a unit type";
  public static readonly createUnitTitle: string = "Create a unit";
  public static readonly updateUnitTitle: string = "Change a unit";
  public static readonly moveUnitTitle: string = "Move a unit";
  public static readonly deleteUnitTitle: string = "Delete a unit";
  public static readonly placeTeammateTitle: string = "Place a teammate in an organization";
  public static readonly removeTeammateFromOrganizationTitle: string = "Remove a teammate from an organization";
  public static readonly openProjectDescription: string = "Opens a folder as a TeamRun project and gives the project.";
  public static readonly forgetProjectDescription: string = "Forgets a project and deletes its chats, after the person allows it; the folder's files stay.";
  public static readonly createChatDescription: string = "Starts an empty chat in a project, or without one in a folder of its own, and gives the chat. "
    + "The teammate named with teammate_id answers there. With organization_id and unit_id or teammate_id, the chat sits under that unit or teammate "
    + "of one of your organizations; a unit's chat starts with its lead and members, and its lead answers unless teammate_id names another.";
  public static readonly organizationPlaceDescription: string = "Gives your place in each organization you belong to: your manager, "
    + "the units you are in, lead or have under you, each with its type and its leader (null when it has none), "
    + "your direct reports, each with the unit without a leader it reports to you through (null when it reports to you directly), "
    + "and their and your manager's Organization chats (null when none exists yet), and the chats placed under you.";
  public static readonly messageReportDescription: string = "Sends a message as from you to one of your direct reports in its Organization chat, "
    + "opening that chat when it doesn't exist yet and asking the person as teamrun_send_message does; pass work down one report at a time "
    + "and end your turn, since a new turn always brings the replies' last text once they end.";
  public static readonly renameChatDescription: string = "Renames a chat.";
  public static readonly moveChatDescription: string = "Moves a chat to another project.";
  public static readonly archiveChatDescription: string = "Archives a chat, after the person allows it: it leaves the person's list of chats, "
    + "and nothing of it is deleted. A message to it, or a question or a flag for the person in it, brings it back.";
  public static readonly unarchiveChatDescription: string = "Takes a chat back from the archive into the person's list of chats.";
  public static readonly anywayDescription: string = "Archives the chat also while a reply, a question, a background task or a reminder is open in it, "
    + "which then goes on; without it, such a chat is refused.";
  public static readonly anywayArgument: string = "anyway";
  public static readonly anywayField: string = "anyway";
  public static readonly deleteChatDescription: string = "Deletes a chat and its messages, after the person allows it.";
  public static readonly addTeammateToChatDescription: string = "Adds a teammate to a chat.";
  public static readonly removeTeammateFromChatDescription: string = "Removes a teammate from a chat, after the person allows it.";
  public static readonly attachChatFolderDescription: string = "Attaches a folder as the main folder of a chat without a project, replacing the one it has, "
    + "after the person allows it; the chat's next reply runs in it. Name chat_id, or teammate_id for a direct report's Organization chat, "
    + "which opens when it doesn't exist yet. It is refused, before the person is asked, while a reply runs in that chat, your own included; "
    + "a turn of another chat in that folder doesn't stop it, and a rewind there makes it wait until the rewind ends.";
  public static readonly addChatFolderDescription: string = "Adds an extra folder to a chat, after the person allows it; the chat's next reply can read and write it. "
    + "Name chat_id, or teammate_id for a direct report's Organization chat, which opens when it doesn't exist yet.";
  public static readonly removeChatFolderDescription: string = "Removes one of a chat's extra folders, after the person allows it; the folder's files stay. "
    + "Name chat_id, or teammate_id for a direct report's Organization chat.";
  public static readonly sendMessageDescription: string = "Sends a message to a chat as from you, after the person allows it, without waiting for its replies; "
    + "a new turn tells you by itself when a reply to it fails or is stopped, and why; "
    + "with wake_when_done, end your turn instead of polling, and a new turn brings the replies' last text once they end.";
  public static readonly cancelRepliesDescription: string = "Stops a chat's working replies and the helpers that work on after an ended one; another chat's only after the person allows it. "
    + "Answers with the id and the teammate of each reply it stopped, and in helpersStopped of each ended reply whose helpers it stopped, without their steps.";
  public static readonly createTeammateDescription: string = "Adds a teammate, after the person allows it.";
  public static readonly moveTeammatesDescription: string = "Moves teammates to another provider of their own Sustain list, as Move to provider does "
    + "in the window's menus, after the person allows it, and answers for each where it works now or why it wasn't moved. "
    + "With teammate_ids alone, each moves in all its chats, also those moved on their own before, except those "
    + "where the person chose another provider; with chat_id, only in that chat, and without teammate_ids, everyone in it. "
    + "It takes no provider outside a teammate's list and none that is used up, turned off or signed out. "
    + "A running reply ends where it started, the next one starts on the new provider, and the teammate stays there until that provider is used up. "
    + "Its permission mode, own provider and list stay as they are.";
  public static readonly moveTeammatesTeammateIdsDescription: string = "The ids of the teammates, as teamrun_list_teammates gives them. "
    + "Leave it out with chat_id to move everyone in that chat.";
  public static readonly moveTeammatesTeammateIdDescription: string = "The id of a teammate.";
  public static readonly moveTeammatesChatIdDescription: string = "The id of the chat to move them in; all their chats when left out.";
  public static readonly moveTeammatesProviderIdDescription: string = "The id of the provider, as teamrun_list_providers gives it.";
  public static readonly moveTeammatesModelDescription: string = "The entry's model, only when a list has the provider more than once with different models.";
  public static readonly updateTeammateDescription: string = "Changes a teammate's name, role, provider, model, effort or context_window (null for the provider's own), after the person allows it; "
    + "what is left out stays. Its permission mode comes along to another provider, as the closest there that allows no more.";
  public static readonly deleteTeammateDescription: string = "Deletes a teammate, after the person allows it.";
  public static readonly readOrganizationDescription: string = "Gives the whole of each organization you belong to, or of organization_id: "
    + "its unit types, its units with their type, parent and lead, and its teammates with their unit and whom they report to, in the order the "
    + "left menu shows them, with the ids the organization tools take.";
  public static readonly createOrganizationDescription: string = "Creates an organization, last in the left menu, after the person allows it, "
    + "places you at its top so you can build it, and gives it; if placing you fails, it still gives the organization and says why.";
  public static readonly createUnitTypeDescription: string = "Adds a unit type, such as Team or Department, to an organization you belong to, "
    + "after the person allows it, and gives it; every unit has one.";
  public static readonly renameUnitTypeDescription: string = "Renames a unit type of an organization you belong to, after the person allows it.";
  public static readonly deleteUnitTypeDescription: string = "Deletes a unit type of an organization you belong to that no unit has, after the person allows it.";
  public static readonly renameOrganizationDescription: string = "Renames an organization you belong to, after the person allows it.";
  public static readonly moveOrganizationDescription: string = "Moves an organization you belong to to a new place among the organizations, "
    + "as dragging it in the left menu does, after the person allows it.";
  public static readonly deleteOrganizationDescription: string = "Deletes an organization you belong to, with its units and its teammates' places, "
    + "after the person allows it; the teammates themselves stay, and its chats lose their place in it and their link to it.";
  public static readonly createUnitDescription: string = "Adds a unit to an organization you belong to, last among its siblings, after the person allows it: "
    + "at the top, or under under_unit_id or under_teammate_id; lead_id names the teammate who leads it, who moves into the unit "
    + "and stops leading any other unit.";
  public static readonly updateUnitDescription: string = "Renames a unit of an organization you belong to, changes its type, sets who leads it, "
    + "or sets or clears its own color, after the person allows it; what is left out stays, and a new lead moves into the unit and stops leading any other unit.";
  public static readonly moveUnitDescription: string = "Moves a unit of an organization you belong to, after the person allows it: under another unit "
    + "with under_unit_id, under a teammate with under_teammate_id, or to the top with under_unit_id null, and to a place among its siblings with order, "
    + "as dragging it in the left menu does; left out, it stays under its parent, and keeps its place there or goes last under a new one.";
  public static readonly deleteUnitDescription: string = "Deletes a unit of an organization you belong to, after the person allows it; "
    + "its units and teammates move up to its parent.";
  public static readonly placeTeammateDescription: string = "Adds a teammate to an organization you belong to, or moves it there, after the person allows it: "
    + "into a unit with under_unit_id, reporting to another teammate with under_teammate_id, or to the top with under_unit_id null, and to a place "
    + "among its siblings with order, as dragging it in the left menu does; left out, it stays under its parent, or goes to the top when new, "
    + "and keeps its place there or goes last under a new one.";
  public static readonly removeTeammateFromOrganizationDescription: string = "Removes a teammate's place in an organization you belong to, "
    + "after the person allows it; the teammate itself stays, the units and teammates under it move up to its parent, "
    + "it stops leading any unit, and the chats placed under it lose their place.";
  public static readonly folderArgument: string = "folder";
  public static readonly titleArgument: string = "title";
  public static readonly teammateIdArgument: string = "teammate_id";
  public static readonly teammateIdsArgument: string = "teammate_ids";
  public static readonly organizationIdArgument: string = "organization_id";
  public static readonly unitIdArgument: string = "unit_id";
  public static readonly textArgument: string = "text";
  public static readonly nameArgument: string = "name";
  public static readonly roleArgument: string = "role";
  public static readonly modelArgument: string = "model";
  public static readonly effortArgument: string = "effort";
  public static readonly speedArgument: string = "speed";
  public static readonly clearArgument: string = "clear";
  public static readonly wakeWhenDoneArgument: string = "wake_when_done";
  public static readonly urgentArgument: string = "urgent";
  public static readonly contextWindowArgument: string = "context_window";
  public static readonly orderArgument: string = "order";
  public static readonly typeIdArgument: string = "type_id";
  public static readonly leadIdArgument: string = "lead_id";
  public static readonly colorArgument: string = "color";
  public static readonly underUnitIdArgument: string = "under_unit_id";
  public static readonly underTeammateIdArgument: string = "under_teammate_id";
  public static readonly folderDescription: string = "The project's folder, as a full path.";
  public static readonly changedProjectIdDescription: string = "The id of the project.";
  public static readonly targetProjectIdDescription: string = "The id of the project to move the chat to.";
  public static readonly newChatProjectIdDescription: string = "The id of the project to start the chat in; a chat without a project when left out.";
  public static readonly newChatTitleDescription: string = "The chat's title; TeamRun names it from its first message when left out.";
  public static readonly chatTitleDescription: string = "The chat's new title.";
  public static readonly teammateIdDescription: string = "The id of the teammate.";
  public static readonly newChatOrganizationIdDescription: string = "The id of one of your organizations to place the chat in, with unit_id or teammate_id.";
  public static readonly newChatUnitIdDescription: string = "The id of the unit in that organization to place the chat under.";
  public static readonly newChatTeammateIdDescription: string = "The id of the teammate who answers in the chat; needed unless unit_id names a unit with a lead. "
    + "With organization_id and no unit_id, the chat sits under this teammate.";
  public static readonly reportIdDescription: string = "The id of your direct report.";
  public static readonly moveCommandDescription: string = "Moves every command that one of your direct reports' running reply in a chat waits on "
    + "to the background, as the person's Move to background does: the reply carries on, the command shows in Background tasks and wakes the report "
    + "when it ends, and the chat shows that you moved it. Only a provider that can move a running command, such as Claude Code, offers one. "
    + "It answers with the commands that moved, the ones that had already ended, the ones already in the background, moved by "
    + "someone else or together with another command, the ones that couldn't "
    + "move, with why, and whether it stopped midway because you can no longer move them.";
  public static readonly moveCommandChatIdDescription: string = "The id of the chat where the report's reply runs, such as its Organization chat "
    + "that teamrun_organization_place gives.";
  public static readonly moveCommandNoRunningTurn: string = "This call's turn has ended, so it can't move a command.";
  public static readonly answerPersonTitle: string = "Answer the person";
  public static readonly answerPersonDescription: string = "Shows the person your answer to a message they sent while your reply runs, word for word, right away, "
    + "under their message; the person doesn't get what you write between two steps otherwise. Use it only for that, once for each such message or once for several, "
    + "never for progress. Without such a message it shows nothing, and the answer belongs in your reply's last text.";
  public static readonly answerPersonTextDescription: string = "The answer as the person reads it, in Markdown.";
  public static readonly answerPersonShown: string = "Shown to the person. Go on with the work.";
  public static readonly answerPersonNoRunningTurn: string = "This call's turn has ended, so its answer wasn't shown.";
  public static readonly takeWaitingTitle: string = "Take in the waiting messages";
  public static readonly takeWaitingDescription: string = "Takes the messages that wait for the end of your running reply into it: the person's queued messages first, "
    + "then those of teammates. In a long reply, take in what waits, such as when a note from TeamRun says so, or between two larger steps: "
    + "a sender may wait for a short answer. Nothing is stopped, and each sender still gets the answer. A message that needs more permission than this reply has "
    + "stays and starts its own reply later, and the answer says why.";
  public static readonly takeWaitingNoRunningTurn: string = "This call's turn has ended, so no message was taken in.";
  public static readonly takeWaitingNone: string = "No message waits for this reply.";
  public static readonly takeWaitingOrder: string = "They come one at a time while you use tools. They were queued to be read after your current work: "
    + "answer or note each one, but do its work in the order the person asked for. One that no longer fits into this reply starts its own reply afterwards.";
  public static readonly alwaysLoadedMeta: JsonObject = { "anthropic/alwaysLoad": true };
  public static readonly giveIssueTool: string = "teamrun_give_issue";
  public static readonly giveIssueTitle: string = "Give a teammate an issue";
  public static readonly giveIssueDescription: string = "Says which teammate works on an issue, so that the person sees it beside that teammate, also before any "
    + "work on it. It sends no message. An issue belongs to one teammate: giving it again moves it. Without teammate_id, it takes the issue from the teammate that has it. "
    + "It refuses an issue that isn't there or is closed, and a pull request.";
  public static readonly issueArgument: string = "issue";
  public static readonly issueDescription: string = "The issue's address, or owner/repository#12 when it is on GitHub.";
  public static readonly issueTeammateIdDescription: string = "The id of the teammate that gets the issue, as teamrun_list_teammates gives it. "
    + "Leave it out to take the issue away.";
  public static readonly issueField: string = "issue";
  public static readonly flagTool: string = "teamrun_flag_for_person";
  public static readonly flagTitle: string = "Flag something for the person";
  public static readonly flagDescription: string = "Puts one line in front of the person, for something to decide or look at that can wait: it shows on your "
    + "status, the chat's row, and above the message box, until the person is done with it or you remove it. Use it only for that, never for a report, "
    + "and never for a question you can't go on without. When you recommend an answer, give it as suggested_answer, and then don't write \"Write \u2026 to \u2026\" in the line. "
    + "You can have 5 open flags. It answers with the flag and its id.";
  public static readonly lineArgument: string = "line";
  public static readonly flagLineDescription: string = "What to decide or look at, in one line of at most 200 characters.";
  public static readonly suggestedAnswerArgument: string = "suggested_answer";
  public static readonly suggestedAnswerDescription: string = "The answer you recommend, in the person's words, in one line of at most 200 characters: "
    + "the person's Answer puts it into their message box, selected, and nothing is sent until they send it. Leave it out when no answer is clear.";
  public static readonly removeFlagTool: string = "teamrun_remove_flag";
  public static readonly removeFlagTitle: string = "Remove a flag";
  public static readonly removeFlagDescription: string = "Removes one of your open flags for the person, once the person answered it or it no longer matters.";
  public static readonly flagIdArgument: string = "flag_id";
  public static readonly flagIdDescription: string = "The flag's id, as teamrun_flag_for_person answered it.";
  public static readonly flagNoRunningTurn: string = "This call's turn has ended, so it can't flag anything or remove a flag.";
  public static readonly listRemindersTool: string = "teamrun_list_reminders";
  public static readonly listRemindersTitle: string = "List your reminders";
  public static readonly listRemindersDescription: string = "Lists the reminders you have waiting in this chat, the next one first, each with its id, text, "
    + "time and schedule. It also has those you set in an earlier session, which your own reminder tools no longer list and which still start a reply.";
  public static readonly cancelReminderTool: string = "teamrun_cancel_reminder";
  public static readonly cancelReminderTitle: string = "Cancel a reminder";
  public static readonly cancelReminderDescription: string = "Cancels one of the reminders you have waiting in this chat, also one you set in an earlier session, "
    + "so that it never starts a reply, and lists those that still wait.";
  public static readonly reminderIdArgument: string = "reminder_id";
  public static readonly reminderIdDescription: string = "The reminder's id, as teamrun_list_reminders gives it.";
  public static readonly remindersNoRunningTurn: string = "This call's turn has ended, so it has no reminders to list or cancel.";
  public static readonly resetTeammateIdDescription: string = "The id of the teammate in this chat whose session to reset; leave it out to reset your own.";
  public static readonly resetSessionDescription: string = "Resets a teammate's session in this chat, or yours: its next turn starts a new session that carries "
    + "nothing from before, neither the chat's messages nor a summary, and the chat shows a divider there. Use it between unrelated tasks; resetting "
    + "another teammate asks the person first.";
  public static readonly resetNoRunningTurn: string = "This call's turn has ended, so it can't reset a session.";
  public static readonly settingsTeammateIdDescription: string = "The id of the teammate in this chat whose model and effort to set; leave it out to set your own.";
  public static readonly chatModelDescription: string = "The model the teammate uses in this chat; its own model when left out.";
  public static readonly chatEffortDescription: string = "The effort the teammate uses in this chat; its own effort when left out.";
  public static readonly chatSpeedDescription: string = "The speed the teammate uses in this chat; its own speed when left out.";
  public static readonly clearSettingsDescription: string = "True to clear the teammate's model, effort and speed for this chat, so it uses its own again.";
  public static readonly setChatSettingsDescription: string = "Sets the model, effort or speed a teammate uses in this chat only, or yours, replacing what was set "
    + "for it in this chat before; clear removes them. A value the teammate's provider doesn't offer is refused with the ones it does. Its next turn uses them, "
    + "and the chat shows who set what. Setting another teammate's asks the person first.";
  public static readonly settingsNoRunningTurn: string = "This call's turn has ended, so it can't set a model or effort.";
  public static readonly settingsNothingToSet: string = "Name a model, effort or speed to set, or set clear to true.";
  public static readonly settingsClearWithValues: string = "Either clear the settings or name a model, effort or speed, not both.";
  public static readonly folderChatIdDescription: string = "The id of the chat; leave it out to name teammate_id instead.";
  public static readonly folderReportIdDescription: string = "The id of your direct report, whose Organization chat this changes, instead of chat_id.";
  public static readonly chatFolderDescription: string = "The folder, as a full path.";
  public static readonly organizationIdDescription: string = "The id of one of your organizations.";
  public static readonly readOrganizationIdDescription: string = "The id of one of your organizations; all of them when left out.";
  public static readonly organizationNameDescription: string = "The organization's name.";
  public static readonly unitIdDescription: string = "The id of the unit in that organization.";
  public static readonly unitNameDescription: string = "The unit's name.";
  public static readonly typeIdDescription: string = "The id of the unit type in that organization.";
  public static readonly unitTypeNameDescription: string = "The unit type's name.";
  public static readonly unitColorDescription: string = "The unit's own color: a kit color's name, such as blue, teal, green, amber, orange, red, magenta or purple, "
    + "or a #rrggbb color in lowercase; null to take its type's color again.";
  public static readonly unitTypeDescription: string = "The id of one of the organization's unit types; its first type when a new unit leaves it out.";
  public static readonly leadIdDescription: string = "The id of the teammate who leads the unit, or null for none.";
  public static readonly underUnitIdDescription: string = "The id of the unit to go under, or null for the top of the organization.";
  public static readonly underTeammateIdDescription: string = "The id of the teammate to go under, who is then the manager.";
  public static readonly orderDescription: string = "The place among the new siblings, 0 first.";
  public static readonly placedTeammateIdDescription: string = "The id of the teammate to place.";
  public static readonly reportOrganizationIdDescription: string = "The id of the organization, when the teammate reports to you in more than one; "
    + "the first such organization when left out.";
  public static readonly messageTextDescription: string = "The message. "
    + "Each teammate it addresses with @<name> at its start or at the start of a line answers it; when it addresses none, the chat's chosen teammate does; "
    + "in an Organization chat always the teammate it belongs to answers; "
    + "a name inside a sentence only mentions the teammate and starts no one.";
  public static readonly wakeWhenDoneDescription: string = "Whether to wake you with a new turn, quoting the replies' last text, once the replies "
    + "this message starts, and the hand-offs they start in that chat, have ended.";
  public static readonly urgentNoteField: string = "urgentNote";
  public static readonly urgentNotes: Readonly<Record<UrgentDelivery, string>> = {
    [UrgentDelivery.Handing]: "The message is being handed to the running reply. TeamRun can't say yet that it was read.",
    [UrgentDelivery.Waiting]: "The running reply takes no message now, because its provider can't, its version is too old, it is only starting, "
      + "or a message from the person or an earlier urgent one goes first. "
      + "The message waits before the other teammates' messages, and still goes in if the reply starts to take one.",
    [UrgentDelivery.NoRunningReply]: "Its teammate writes no reply in that chat now, so the message starts one, before the other teammates' messages.",
    [UrgentDelivery.NeedsPermission]: "Its teammate may do more than you without asking, so the message can't go into the running reply. "
      + "It waits before the other teammates' messages, and the person is asked before it is answered.",
    [UrgentDelivery.SeveralTeammates]: "The message addresses several teammates, so it goes into no running reply. "
      + "Each answers it in a reply of its own, before the other teammates' messages; to reach a running reply, send it to one teammate."
  };
  public static readonly urgentDescription: string = "Whether the message goes into the reply its teammate is writing now, instead of waiting for that reply's end. "
    + "Use it only to stop or correct work that is running; leave it out for new work, answers, reports and thanks, for which an ordinary message is right. "
    + "When it can't go in, it waits before the other teammates' messages.";
  public static readonly teammateNameDescription: string = "The teammate's name.";
  public static readonly roleDescription: string = "The teammate's role, which its instructions start with.";
  public static readonly teammateProviderDescription: string = "The id of the provider the teammate answers with.";
  public static readonly modelDescription: string = "The model; the provider's default when left out.";
  public static readonly effortDescription: string = "The effort; the model's default when left out.";
  public static readonly contextWindowDescription: string =
    "The context window in tokens, within the bounds the model offers, or null for the provider's own; it applies from the teammate's next message.";
  public static readonly rootPathField: string = "rootPath";
  public static readonly projectIdField: string = "projectId";
  public static readonly chatIdField: string = "chatId";
  public static readonly expectedFilesField: string = "expectedFiles";
  public static readonly teammateIdField: string = "teammateId";
  public static readonly teammateIdsField: string = "teammateIds";
  public static readonly organizationIdField: string = "organizationId";
  public static readonly departmentIdField: string = "departmentId";
  public static readonly placeTeammateIdField: string = "placeTeammateId";
  public static readonly placeField: string = "place";
  public static readonly parentField: string = "parent";
  public static readonly folderField: string = "folder";
  public static readonly orderField: string = "order";
  public static readonly typeIdField: string = "typeId";
  public static readonly colorField: string = "color";
  public static readonly leaderIdField: string = "leaderId";
  public static readonly underUnitIdField: string = "underUnitId";
  public static readonly underTeammateIdField: string = "underTeammateId";
  public static readonly idField: string = "id";
  public static readonly leadIdField: string = "leadId";
  public static readonly unitIdField: string = "unitId";
  public static readonly reportsToIdField: string = "reportsToId";
  public static readonly unitTypesField: string = "unitTypes";
  public static readonly unitsField: string = "units";
  public static readonly teammatesField: string = "teammates";
  public static readonly reportIdField: string = "reportId";
  public static readonly sentField: string = "sent";
  public static readonly titleField: string = "title";
  public static readonly nameField: string = "name";
  public static readonly roleField: string = "role";
  public static readonly providerIdField: string = "providerId";
  public static readonly harnessField: string = "harness";
  public static readonly modelField: string = "model";
  public static readonly effortField: string = "effort";
  public static readonly speedField: string = "speed";
  public static readonly modeField: string = "mode";
  public static readonly contextWindowField: string = "contextWindow";
  public static readonly binaryPathField: string = "binaryPath";
  public static readonly serverAddressField: string = "serverAddress";
  public static readonly expectedProviderIdField: string = "expectedProviderId";
  public static readonly projectLabel: string = "Project";
  public static readonly folderLabel: string = "Folder";
  public static readonly replacesLabel: string = "Replaces";
  public static readonly givenLabel: string = "As given";
  public static readonly chatsLabel: string = "Chats";
  public static readonly filesLabel: string = "Files";
  public static readonly chatLabel: string = "Chat";
  public static readonly openWorkLabel: string = "Still open";
  public static readonly teammateLabel: string = "Teammate";
  public static readonly nameLabel: string = "Name";
  public static readonly roleLabel: string = "Role";
  public static readonly providerLabel: string = "Provider";
  public static readonly serverLabel: string = "Model server";
  public static readonly modelLabel: string = "Model";
  public static readonly effortLabel: string = "Effort";
  public static readonly speedLabel: string = "Speed";
  public static readonly modeLabel: string = "Permission mode";
  public static readonly closestModeValue: string = "the closest that allows no more";
  public static readonly contextWindowLabel: string = "Context window";
  public static readonly organizationLabel: string = "Organization";
  public static readonly unitLabel: string = "Unit";
  public static readonly unitsLabel: string = "Units";
  public static readonly teammatesLabel: string = "Teammates";
  public static readonly typeLabel: string = "Type";
  public static readonly colorLabel: string = "Color";
  public static readonly typeColorLabel: string = "The type's color";
  public static readonly unitTypeLabel: string = "Unit type";
  public static readonly leadLabel: string = "Lead";
  public static readonly underLabel: string = "Under";
  public static readonly reportsToLabel: string = "Reports to";
  public static readonly positionLabel: string = "Position";
  public static readonly topValue: string = "Top of the organization";
  public static readonly atTopLabel: string = "At its top";
  public static readonly noLeadValue: string = "None";
  public static readonly noProviderValue: string = "No provider";
  public static readonly changedBeforeAllowed: string = "What the person allowed changed before TeamRun acted, so nothing changed.";
  public static readonly ownChatRefused: string = "A teammate can't delete the chat it is answering in, since its reply couldn't record the result.";
  public static readonly ownProjectChatRefused: string =
    "A teammate can't delete a chat in the project it is answering in, since TeamRun changes no chat of a project while a turn runs there.";
  public static readonly ownProjectRefused: string = "A teammate can't forget the project of the chat it is answering in, since its reply couldn't record the result.";
  public static readonly ownMembershipRefused: string = "A teammate can't remove itself from the chat it is answering in, since its reply couldn't record the result.";
  public static readonly callerRefused: string = "A teammate can't delete itself while it answers, since its reply couldn't record the result.";
  public static readonly chatFilesNotCounted: string = "Couldn't count the chat's files, so nothing changed.";
  public static readonly chatFilesMoveRefused: string = "A teammate can't move a chat without a project whose folder holds files; the person moves it with Move to project… in TeamRun's window, which asks first.";
  public static readonly noRunningTurn: string = "This call's turn has ended, so it can't send as its teammate.";
  public static readonly organizationSubjectMissing: string = "The organization, unit, unit type or teammate this change names doesn't exist, so nothing changed.";
  public static readonly unscopedCallRefused: string = "The call names no chat and teammate, so nothing changed.";
  public static readonly teammateOnlyRefused: string = "Only a teammate can use this.";
  public static readonly placeIncomplete: string = "Name organization_id with unit_id or teammate_id to place a chat.";
  public static readonly chatTeammateRequired: string = "Name the teammate who answers in this chat.";
  public static readonly placeOutsideRefused: string = "A chat can be placed only in an organization you belong to.";
  public static readonly folderChatIncomplete: string = "Name exactly one of chat_id or teammate_id, with organization_id only beside teammate_id.";
  public static readonly organizationOutsideRefused: string = "A teammate can change only an organization it belongs to.";
  public static readonly organizationReadOutsideRefused: string = "A teammate can read only an organization it belongs to.";
  public static readonly underIncomplete: string = "Name at most one of under_unit_id or under_teammate_id.";
  public static readonly subAgentNoRunningTurn: string = "This call's turn has ended, so it has no sub-agents to start, wait for or stop.";
  public static readonly startSubAgentTool: string = "teamrun_start_sub_agent";
  public static readonly waitSubAgentsTool: string = "teamrun_wait_sub_agents";
  public static readonly stopSubAgentTool: string = "teamrun_stop_sub_agent";
  public static readonly startSubAgentTitle: string = "Start a sub-agent";
  public static readonly waitSubAgentsTitle: string = "Wait for sub-agents";
  public static readonly stopSubAgentTitle: string = "Stop a sub-agent";
  public static readonly startSubAgentDescription: string = "Starts a sub-agent on your provider and model that works on a brief in this chat's folder "
    + "and sees nothing else of the chat: an explorer only reads, a helper works in your mode, one at a time per folder; answers at once "
    + "with its id, and teamrun_wait_sub_agents gives its last message once it ends; one still running when your turn ends wakes you with "
    + "a new turn and its summary when it ends. A helper with a teammate is that teammate of this chat instead, on its own provider, model and role, "
    + "in its own mode or, when that is above yours, the highest of its modes not above yours.";
  public static readonly waitSubAgentsDescription: string = "Waits until one of your sub-agents ends, or for at most the given seconds, "
    + "then gives each ended one's status and last message and the ids still running; call it again to keep waiting.";
  public static readonly stopSubAgentDescription: string = "Stops one of your sub-agents and gives how it ended.";
  public static readonly explorerAgent: string = "explorer";
  public static readonly helperAgent: string = "helper";
  public static readonly agentArgument: string = "agent";
  public static readonly descriptionArgument: string = "description";
  public static readonly briefArgument: string = "brief";
  public static readonly teammateArgument: string = "teammate";
  public static readonly teammateDescription: string = "The name of a teammate of this chat that runs the helper instead of you; leave it out for your own helper.";
  public static readonly subAgentIdArgument: string = "sub_agent_id";
  public static readonly subAgentIdsArgument: string = "sub_agent_ids";
  public static readonly secondsArgument: string = "seconds";
  public static readonly agentDescription: string = "Who runs it: explorer, which reads and changes nothing, or helper, which works as you do.";
  public static readonly subAgentDescriptionDescription: string = "Three to six words on what it does, its row's title.";
  public static readonly briefDescription: string = "The whole task, with everything it needs to know.";
  public static readonly subAgentIdDescription: string = "The sub-agent's id, as teamrun_start_sub_agent gave it.";
  public static readonly subAgentIdsDescription: string = "The sub-agents to wait for; all of yours when left out.";
  public static readonly secondsDescription: string = "How long to wait at most, in seconds.";
  public static readonly commandNoRunningTurn: string = "This call's turn has ended, so it can't start a background command.";
  public static readonly runInBackgroundTool: string = "teamrun_run_in_background";
  public static readonly runInBackgroundTitle: string = "Run a command in the background";
  public static readonly runInBackgroundDescription: string = "Runs a shell command in the background in this chat's folder, such as a build, "
    + "a test run or a server, and answers at once with its id; it shows in the chat's Background tasks with its output, and when it ends "
    + "you're woken with a new turn quoting its exit code and last lines, so end your turn instead of waiting for it.";
  public static readonly commandArgument: string = "command";
  public static readonly commandDescription: string = "The command line, run by the person's shell: cmd.exe on Windows, which takes one line "
    + "of at most 8,191 characters with its own path and flags, so join commands with &&; else $SHELL or sh.";
  public static readonly commandDescriptionDescription: string = "Three to six words on what it does, its row's title.";
  public static readonly dataEvent: string = "data";
  public static readonly utf8Encoding: BufferEncoding = "utf8";
  public static readonly windowsPlatform: string = "win32";
  public static readonly windowsShell: string = "cmd.exe";
  public static readonly windowsShellVariable: string = "ComSpec";
  public static readonly windowsShellFlags: readonly string[] = ["/d", "/s", "/c"];
  public static readonly windowsLineBreaks: RegExp = /[\r\n]/;
  public static readonly windowsCommandLineBreak: string = "On Windows, cmd.exe runs only a command's first line; join its commands with && on one line.";
  public static readonly posixShell: string = "/bin/sh";
  public static readonly posixShellVariable: string = "SHELL";
  public static readonly posixShellFlag: string = "-c";
  public static readonly permissionDenied: string = "The person didn't allow it, so nothing changed.";
  public static readonly permissionExpired: string = "Nobody answered in time, so nothing changed.";
  public static readonly permissionWithdrawn: string = "The call ended before the person answered, so nothing changed.";
  public static readonly changeDone: string = "Done.";
  public static readonly stoppedField: string = "stopped";
  public static readonly helpersStoppedField: string = "helpersStopped";
  public static readonly toolTextBytes: number = 256 * 1024;
  public static readonly toolTextPartLength: number = 80_000;
  public static readonly toolAnswerBytes: number = 2 * 1024 * 1024 - 128 * 1024;
  public static readonly toolAnswerCut: string = "The rest of this answer was left out, because one answer holds at most about 2 MB. Ask for less at once where the tool allows it.";

  public static formatVoiceTooLong(most: number): string {
    return `The speech process takes at most ${most} characters at once.`;
  }

  public static formatAutomationRepositoryHidden(repository: string): string {
    return `GitHub doesn't show ${repository} to the signed-in account.`;
  }

  public static formatQuestion(question: string, schema: JsonObject | null): string {
    const form = Object.isNull(schema) ? "Answer with text only." : `Answer with one JSON value matching this schema: ${JSON.stringify(schema)}`;
    return `${form}\n\n${question}`;
  }

  public static formatCreatedPullRequestUnread(reason: string): string {
    return `The pull request a teammate opened wasn't kept: its answer couldn't be read (${reason}).`;
  }

  public static formatCreatedPullRequestAddressInvalid(url: string): string {
    return `The pull request's address ${url} isn't a URL.`;
  }

  public static formatCreatedPullRequestUnkept(url: string, reason: string): string {
    return `The pull request ${url} a teammate opened wasn't kept: ${reason}`;
  }

  public static formatReplyTooLarge(method: string, length: number, limit: number): string {
    return `The reply to ${method} is ${length} characters, over the frame limit of ${limit}, so it was not sent.`;
  }

  public static formatEventTooLarge(name: string, length: number, limit: number): string {
    return `The event ${name} is ${length} characters, over the frame limit of ${limit}, so it was not sent.`;
  }

  public static formatIssueName(path: string, number: number): string {
    return `${path}#${number}`;
  }

  public static formatIssueNotFound(name: string): string {
    return `Nothing was given: ${name} isn't there.`;
  }

  public static formatNotAnIssue(name: string): string {
    return `Nothing was given: ${name} is a pull request, not an issue.`;
  }

  public static formatIssueClosed(name: string): string {
    return `Nothing was given: ${name} is closed.`;
  }

  public static formatIssueGivenUnread(name: string, reason: string): string {
    return `Done, but TeamRun couldn't read ${name}, so check that it's there: ${reason}`;
  }

  public static formatSharedMcpAccountInactive(account: string): string {
    return `The ${account} module isn't on, so TeamRun can't use its sign-in.`;
  }

  public static formatGitHubOrigin(host: string, path: string): string {
    return `${host}/${path}`;
  }

  public static formatSharedMcpRemoteUnreadable(kind: string): string {
    return `TeamRun couldn't read the working folder's origin remote (${kind}), so it asks for the first GitHub account.`;
  }

  public static formatWindowsShellCommand(command: string): string {
    return `"${command}"`;
  }

  public static formatBlankArgument(name: string): string {
    return `The argument ${name} needs text that isn't blank, so nothing changed.`;
  }

  public static formatHandlerMissing(name: string): string {
    return `TeamRun has no command or method ${name} for its tool.`;
  }

  public static formatDatabaseFileName(moduleId: string): string {
    return `${moduleId}${Resources.databaseFileExtension}`;
  }

  public static formatQualifiedName(moduleId: string, name: string): string {
    return `${moduleId}${Resources.nameSeparator}${name.charAt(0).toLowerCase()}${name.slice(1)}`;
  }

  public static formatLoopbackHost(port: number): string {
    return `${Resources.loopbackAddress}:${port}`;
  }

  public static formatMcpEndpointUrl(port: number): string {
    return `http://${Resources.formatLoopbackHost(port)}${Resources.mcpEndpointPath}`;
  }

  public static formatPanelAnswer(panel: string, chatId: string | null, open: boolean): string {
    const chat = `the chat ${String(chatId)}`;
    const named = Object.isNull(chatId) ? `the panel ${panel}` : panel === Resources.pagePanel ? `the Browser page of ${chat}` : chat;
    return `${open ? "Opened" : "Closed"} ${named} in a TeamRun window.`;
  }

  public static formatPageNotOpened(failure: string, reason: string): string {
    return `${failure} TeamRun couldn't open it: ${reason}`;
  }

  public static formatWaitingTaken(taken: WaitingMessagesTaken): string {
    const count = taken.fromPerson + taken.fromOthers;
    const left = taken.left.map(t => `- From ${t.from ?? "the person"}: ${t.reason}`);
    return [
      ...count === 0 ? [] : [`${count} waiting ${count === 1 ? "message comes" : "messages come"} into this reply, ${taken.fromPerson} from the person and `
        + `${taken.fromOthers} from teammates. ${Resources.takeWaitingOrder}`],
      ...left.length === 0 ? [] : [`${left.length} ${left.length === 1 ? "message stays" : "messages stay"} until this reply ends:`, ...left],
      ...count + left.length === 0 ? [Resources.takeWaitingNone] : []
    ].join("\n");
  }

  public static formatToolOrigin(tool: string): string {
    return `${Resources.toolOriginPrefix}${tool}`;
  }

  public static formatNoChangeView(method: string): string {
    return `TeamRun's tools asked about the method ${method}, which shows no change to ask about.`;
  }

  public static formatNoMethodForTools(method: string): string {
    return `TeamRun's tools reached for the method ${method}, which the runtime part doesn't register.`;
  }

  public static formatNotTeamRunTool(tool: string): string {
    return `TeamRun's MCP server serves only TeamRun's, Terminal's, computer use's, the Browser's and the Git modules' tools, not ${tool}.`;
  }

  public static formatPermissionAction(moduleId: string, tool: string): string {
    const words = tool.split("_").slice(1);
    return `${moduleId}${Resources.nameSeparator}${words[0]}${words.slice(1).map(t => t.charAt(0).toUpperCase() + t.slice(1)).join("")}`;
  }

  public static formatOpenProjectRequest(name: string): string {
    return `Open the folder "${name}" as a project`;
  }

  public static formatMoveChatRequest(title: string, project: string): string {
    return `Move the chat "${title}" to the project "${project}"`;
  }

  public static formatForgetProjectRequest(name: string, chats: number): string {
    return `Forget the project "${name}" and delete its ${chats === 1 ? "chat" : `${chats} chats`}`;
  }

  public static formatArchiveChatRequest(title: string): string {
    return `Archive the chat "${title}"`;
  }

  public static formatDeleteChatRequest(title: string, files: number): string {
    return files === 0 ? `Delete the chat "${title}"` : `Delete the chat "${title}" and the ${files === 1 ? "file" : `${files} files`} it holds`;
  }

  public static formatResetSessionRequest(teammate: string, title: string): string {
    return `Reset ${teammate}'s session in the chat "${title}"`;
  }

  public static formatResetTeammateNotInChat(teammateId: string): string {
    return `Teammate ${teammateId} isn't in this chat.`;
  }

  public static formatSetChatSettingsRequest(teammate: string, title: string, values: readonly string[]): string {
    return `Set ${teammate}'s ${values.join(", ")} in the chat "${title}"`;
  }

  public static formatClearChatSettingsRequest(teammate: string, title: string): string {
    return `Clear ${teammate}'s model and effort in the chat "${title}"`;
  }

  public static formatRemoveTeammateRequest(teammate: string, title: string): string {
    return `Remove ${teammate} from the chat "${title}"`;
  }

  public static formatCancelRepliesRequest(title: string): string {
    return `Stop the replies in the chat "${title}"`;
  }

  public static formatAttachFolderRequest(title: string): string {
    return `Attach a main folder to the chat "${title}"`;
  }

  public static formatAddFolderRequest(title: string): string {
    return `Add an extra folder to the chat "${title}"`;
  }

  public static formatRemoveFolderRequest(title: string): string {
    return `Remove an extra folder from the chat "${title}"`;
  }

  public static formatFolderNotAbsolute(folder: string): string {
    return `The folder "${folder}" is not a full path, so nothing changed.`;
  }

  public static formatFolderMissing(folder: string): string {
    return `The folder "${folder}" doesn't exist, so nothing changed.`;
  }

  public static formatFolderUnreachable(folder: string): string {
    return `The folder "${folder}" can't be read or didn't answer in time, so nothing changed.`;
  }

  public static formatFolderElsewhere(folder: string, real: string): string {
    return `The folder "${folder}" is really "${real}", so nothing changed. Ask again with "${real}" if that is the folder you mean.`;
  }

  public static formatChatInProject(title: string): string {
    return `The chat "${title}" is in a project, whose folder is its main folder, so nothing changed.`;
  }

  public static formatNotExtraFolder(folder: string, title: string): string {
    return `The folder "${folder}" isn't one of the chat "${title}"'s extra folders, so nothing changed.`;
  }

  public static formatCreateTeammateRequest(name: string): string {
    return `Add the teammate ${name}`;
  }

  public static formatUpdateTeammateRequest(name: string): string {
    return `Change the teammate ${name}`;
  }

  public static formatMoveTeammatesRequest(names: readonly string[], provider: string): string {
    return `Move ${names.length === 1 ? names[0] : `${names.length} teammates`} to ${provider}`;
  }

  public static formatContextWindowTokens(tokens: number): string {
    return `${tokens.toLocaleString("en-US")} tokens`;
  }

  public static formatDeleteTeammateRequest(name: string): string {
    return `Delete the teammate ${name}`;
  }

  public static formatCreateOrganizationRequest(name: string): string {
    return `Create the organization "${name}"`;
  }

  public static formatCreatorNotPlaced(organizationId: string, reason: string): string {
    return `The organization ${organizationId} was created, but placing you at its top failed: ${reason} The organization tools refuse you there until the person `
      + "places you in it; don't create it again.";
  }

  public static formatRenameOrganizationRequest(name: string): string {
    return `Rename the organization "${name}"`;
  }

  public static formatMoveOrganizationRequest(name: string): string {
    return `Move the organization "${name}"`;
  }

  public static formatDeleteOrganizationRequest(name: string): string {
    return `Delete the organization "${name}"`;
  }

  public static formatCreateUnitTypeRequest(name: string, organization: string): string {
    return `Add the unit type "${name}" to "${organization}"`;
  }

  public static formatRenameUnitTypeRequest(name: string): string {
    return `Rename the unit type "${name}"`;
  }

  public static formatDeleteUnitTypeRequest(name: string): string {
    return `Delete the unit type "${name}"`;
  }

  public static formatCreateUnitRequest(name: string, organization: string): string {
    return `Add the unit "${name}" to "${organization}"`;
  }

  public static formatUpdateUnitRequest(name: string): string {
    return `Change the unit "${name}"`;
  }

  public static formatMoveUnitRequest(name: string): string {
    return `Move the unit "${name}"`;
  }

  public static formatDeleteUnitRequest(name: string): string {
    return `Delete the unit "${name}"`;
  }

  public static formatPlaceTeammateRequest(name: string, organization: string): string {
    return `Place ${name} in "${organization}"`;
  }

  public static formatRemoveTeammateFromOrganizationRequest(name: string, organization: string): string {
    return `Remove ${name} from "${organization}"`;
  }

  public static formatCommand(productSlug: string, moduleId: string): string {
    return `${productSlug} ${moduleId}`;
  }

  public static formatChatTerminalsNotClosed(chatId: string, kind: string): string {
    return `The terminals of deleted chat ${chatId} could not be closed (${kind}).`;
  }

  public static formatChatPagesNotRemoved(chatId: string, kind: string): string {
    return `The pages of deleted chat ${chatId} could not be removed (${kind}).`;
  }

  public static formatReplyWork(teammate: string): string {
    return `${teammate} is replying.`;
  }

  public static formatWaitingAnswer(teammate: string, chat: string): string {
    return `${teammate} waits for you in ${chat}`;
  }

  public static formatWaitingAnswersUnread(reason: string): string {
    return `What waits for the person's answer couldn't be read, so the tray's menu may not list it: ${reason}`;
  }

  public static formatReplyFailed(name: string | null): string {
    return Object.isNull(name) ? "A reply failed" : `${name}'s reply failed`;
  }

  public static formatProposeAutomationRequest(name: string, teammate: string): string {
    return `Add the ${ProtocolResources.automationWord} "${name}", which starts ${teammate} by itself`;
  }

  public static formatAutomationMode({ name, level }: AutomationMode): string {
    const shown = name ?? Resources.automationOwnMode;
    if (Object.isNull(level))
      return `${shown}. TeamRun doesn't know what this mode allows, so a run may work without asking you`;
    return level === CoreResources.handOffUnrestrictedLevel ? `${shown}. A run works without asking you, also while you are away` : shown;
  }

  public static formatAutomationAdded(name: string): string {
    return `Added "${name}". The person can change or remove it under ${ProtocolResources.automationsWord}.`;
  }

  public static formatAutomationStarts({ time, watch }: AutomationRule): string {
    return [...Object.isNull(time) ? [] : [Resources.formatAutomationTime(time)], ...Object.isNull(watch) ? [] : [Resources.formatAutomationWatch(watch)]].join();
  }

  private static formatAutomationTime({ repeat, time, date, days, hours }: AutomationTime): string {
    switch (repeat) {
      case AutomationRepeat.Hours:
        return hours === 1 ? "Every hour" : `Every ${String(hours)} hours`;
      case AutomationRepeat.Once:
        return `Once on ${String(date)} at ${String(time)}`;
      case AutomationRepeat.Weekdays:
        return `${days.map(t => Resources.weekdayNames[t]).join(", ")} at ${String(time)}`;
      default:
        return `Every day at ${String(time)}`;
    }
  }

  private static formatAutomationWatch({ event, repository, isOnlyMine }: AutomationWatch): string {
    return `When ${Resources.gitHubEventTexts[event]} in ${repository}, by someone who can write there${isOnlyMine ? ", only on what you opened" : String.empty}`;
  }

  public static formatAutomationWaits(name: string): string {
    return `“${name}” waits for you`;
  }

  public static formatAutomationOff(name: string): string {
    return `“${name}” turned itself off`;
  }

  public static formatProviderUpdateAvailable(name: string, version: string): string {
    return `${name} ${version} is available`;
  }

  public static formatProviderUpdated(name: string, version: string): string {
    return `${name} updated to ${version}`;
  }

  public static formatProviderNotUpdated(name: string, version: string): string {
    return `${name} couldn't be updated to ${version}`;
  }

  public static formatProviderNotUpdatedReason(reason: string): string {
    return `The version you had stays in use, and TeamRun tries again later.\n${reason}`;
  }

  public static formatBackupsStopped(time: string, count: number, canLetGo: boolean): string {
    return canLetGo
      ? `${count} older backups have saved data that is missing now, so they are kept. Let them go to get new backups again. The last backup is from ${time}.`
      : `${count} older backups couldn't be compared with the last one, so they are kept. The last backup is from ${time}.`;
  }

  public static formatLongSave(name: string, step: SaveStep, stepTime: number, time: number, held: number, holder: string | null,
    failure: string | null, others: number): string {
    return `A save takes long: ${name}, ${Resources.saveSteps[step]} for ${Math.round(stepTime)} ms, ${Resources.formatSaveTime(time, held)}; `
      + `the turn is with ${holder ?? "no other"}; last error: ${failure ?? "none"}; other saves waiting: ${others}.`;
  }

  public static nameStatement(statement: string): string {
    return statement.replace(Resources.statementNamePattern, Resources.statementNameReplacement).trim();
  }

  public static formatHeldRuntime(held: number, processor: number, times: ReadonlyMap<string, number>, requests: readonly string[]): string {
    const known = [...times.values()].reduce((sum, t) => sum + t, 0);
    const parts = [...times].map(([name, time]) => `${name} ${Math.round(time)} ms`);
    const least = held - Resources.heldCheckPause;
    const other = [least, held].map(t => Math.round(Math.max(0, t - known))).join(" to ");
    return `The runtime was held for ${Math.round(least)} to ${Math.round(held)} ms, ${Math.round(processor)} ms of them on the processor: `
      + `${[...parts, `other work ${other} ms`].join(", ")}; `
      + `requests meanwhile: ${requests.length === 0 ? "none" : requests.join(", ")}.`;
  }

  public static formatTurnHolder(name: string, step: SaveStep, stepTime: number): string {
    return `${name}, ${Resources.saveSteps[step]} for ${Math.round(stepTime)} ms`;
  }

  private static formatSaveTime(time: number, held: number): string {
    return `${Math.round(time)} ms in all${held < 1 ? String.empty : `, ${Math.round(held)} ms of them while the runtime was held`}`;
  }

  public static formatLongSaveDone(name: string, time: number, held: number, longest: SaveStep, longestTime: number): string {
    return `The long save is done: ${name}, ${Resources.formatSaveTime(time, held)}; `
      + `its longest step was ${Resources.saveSteps[longest]}, ${Math.round(longestTime)} ms.`;
  }

  public static formatNoticeNotPosted(kind: string, failure: string): string {
    return `TeamRun could not post a ${kind} notification: ${failure}.`;
  }

  public static formatStopFailed(kind: string): string {
    return `TeamRun couldn't stop every agent (${kind}).`;
  }

  public static formatResumeFailed(kind: string): string {
    return `TeamRun couldn't let every chat go on after agents were resumed (${kind}).`;
  }

  public static formatSessionStopFailed(kind: string): string {
    return `TeamRun couldn't end the turn of a tool session a module stopped (${kind}).`;
  }

  public static formatEndpointFailed(kind: string): string {
    return `TeamRun's MCP endpoint failed while listening (${kind}).`;
  }

  public static formatOutsideToolUnknown(name: string): string {
    return `TeamRun's outside endpoint has no tool ${JSON.stringify(name)}.`;
  }

  public static formatOutsidePortFailure(port: number, code: string | null): string {
    return code === "EADDRINUSE" ? `Port ${port} is in use; choose another in Settings.` : `The endpoint couldn't listen on port ${port}.`;
  }

  public static formatSharedMcpCallbackFailed(kind: string): string {
    return `The shared MCP sign-in's callback listener failed (${kind}).`;
  }

  public static formatAttachmentNotClosed(kind: string): string {
    return `TeamRun couldn't close an attached file after copying it (${kind}).`;
  }

  public static formatOutsideNotApplied(kind: string): string {
    return `TeamRun couldn't apply the outside sessions settings (${kind}).`;
  }

  public static formatOutsideNotListening(port: number, kind: string): string {
    return `TeamRun's outside endpoint could not listen on port ${port} (${kind}).`;
  }

  public static formatEndpointNotListening(kind: string): string {
    return `TeamRun's MCP endpoint could not listen, so every teammate's turn fails, saying so, until TeamRun restarts (${kind}).`;
  }

  public static formatCommandNotWritten(kind: string): string {
    return `Teammates can't reach other chats: TeamRun's command for them could not be written (${kind}).`;
  }

  public static formatMigrationId(id: string): string {
    return id.toLowerCase().replaceAll(Resources.migrationIdSeparator, Resources.migrationIdWordSeparator);
  }

  public static formatAttachRefused(reason: string): string {
    return `${reason} A chat's main folder changes only while no reply runs in that chat, `
      + "so TeamRun didn't ask the person; attach it once that chat's reply ends, or ask the person to.";
  }

  public static formatProgramRefused(program: string): string {
    return `Noldova Desktop refused to start the program ${program} with a value that isn't an error.`;
  }

  public static formatProgramNotStarted(program: string, origin: ProcessOrigin | null, kind: string): string {
    return Object.isNull(origin)
      ? `The program ${program} could not start: ${kind}.`
      : `The provider program ${program} of ${origin.kind} for ${CoreResources.formatLoggedProvider(origin.providerId)} could not start: ${kind}.`;
  }

  public static formatSharedMcpRedirectUrl(port: number): string {
    return `http://${Resources.loopbackAddress}:${port}${Resources.sharedMcpCallbackPath}`;
  }

  public static formatSharedMcpSignInDenied(reason: string): string {
    return `The sign-in was refused: ${reason}.`;
  }

  public static formatSharedMcpSignInFailed(reason: string): string {
    return `TeamRun couldn't finish the sign-in. ${reason}`;
  }

  public static formatSharedMcpRefreshFailed(reason: string): string {
    return `TeamRun couldn't renew its sign-in. ${reason}`;
  }

  public static formatBackgroundSavesNotStarted(reason: string): string {
    return `TeamRun can't save in the background, so each save holds it until the disk has the change: ${reason}`;
  }

  public static formatLastingWorkUnread(reason: string): string {
    return `TeamRun couldn't read the work that runs apart from a reply, so a restart may not ask about it: ${reason}`;
  }

  public static formatLastingWorkNotStopped(description: string, reason: string): string {
    return `TeamRun couldn't stop the work "${description}" when asked to: ${reason}`;
  }
}
