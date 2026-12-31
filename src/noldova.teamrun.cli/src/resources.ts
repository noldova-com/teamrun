/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import {
  type Approval, type ChatMemberSettings, type ChatReplySettings, type ContentClip, type ContentRange, type Chat,
  type ChatRewindResult, type ChatSearchHit, type ChatStoppedReply, type CutRange, DetailKind, type LimitPool, type Message, type MessageSender,
  type MessageSendOutcome, type MessageSendResult, MessageStatus, type PersonFlag, type PlanUsage, type Project, type Provider,
  ProviderContextWindows, ProviderIdentity, type ProviderModel, RequestedSettings, type RunningSettings, type Teammate, type TeammateUsage,
  type UsageResets, type WaitingMessage
} from "@noldova/teamrun.protocol";

import { NamedSetting } from "./models/named-setting.js";

export class Resources {
  public static readonly moduleId: string = "teamrun";
  public static readonly nameSeparator: string = ".";
  public static readonly lineSeparator: string = "\n";
  public static readonly columnSeparator: string = "  ";
  public static readonly providerDisabled: string = "Disabled";
  public static readonly wordSeparator: string = " ";
  public static readonly listSeparator: string = ", ";
  public static readonly emptyList: string = "(none)";
  public static readonly anySpacePattern: RegExp = /\s/gu;
  public static readonly messageTime: Intl.DateTimeFormat = new Intl.DateTimeFormat("en-US", {
    year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short"
  });

  public static readonly projectsCommand: string = "teamrun.listProjects";
  public static readonly chatsCommand: string = "teamrun.listChats";
  public static readonly newChatCommand: string = "teamrun.newChat";
  public static readonly renameChatCommand: string = "teamrun.renameChat";
  public static readonly deleteChatCommand: string = "teamrun.deleteChat";
  public static readonly archiveChatCommand: string = "teamrun.archiveChat";
  public static readonly unarchiveChatCommand: string = "teamrun.unarchiveChat";
  public static readonly anywayValue: string = "anyway";
  public static readonly archivedState: string = "archived";
  public static readonly waitingStatus: string = "Waiting for a reply";
  public static readonly unreadStatus: string = "Not read";
  public static readonly continuedStatus: string = "continued";
  public static readonly paragraphSeparator: string = "\n\n";
  public static readonly followingLimit: number = 50;
  public static readonly messagesCommand: string = "teamrun.listMessages";
  public static readonly schemaValue: string = "schema";
  public static readonly schemaBytes: number = 16384;
  public static readonly schemaDepth: number = 12;
  public static readonly schemaKeywords: readonly string[] = ["type", "description", "enum", "items", "properties", "required", "additionalProperties"];
  public static readonly schemaTypes: readonly string[] = ["object", "array", "integer", "number", "boolean", "string", "null"];
  public static readonly invalidSchema: string = "Give a supported answer schema of at most 16384 bytes and 12 levels.";
  public static readonly invalidAnswerCode: string = "InvalidAnswer";
  public static readonly invalidAnswer: string = "The answer did not match the requested form.";
  public static readonly systemRootVariable: string = "SystemRoot";
  public static readonly windowsPowerShell: readonly string[] = ["System32", "WindowsPowerShell", "v1.0", "powershell.exe"];
  public static readonly callerLookupTimeout: number = 10000;
  public static readonly callerUnavailableCode: string = "CallerUnavailable";
  public static readonly callerUnavailable: string = "TeamRun could not identify the program that asked.";
  public static readonly runAsNodeVariable: string = "ELECTRON_RUN_AS_NODE";
  public static readonly linuxPlatform: string = "linux";
  public static readonly processParentPattern: RegExp = /\) \S (\d+) /;
  public static readonly callerCheckMilliseconds: number = 500;
  public static readonly cancelledCode: string = "Cancelled";
  public static readonly questionCancelled: string = "The program that asked the question ended.";
  public static readonly askProvidersCommand: string = "teamrun.listAskProviders";
  public static readonly askTeammatesCommand: string = "teamrun.listAskTeammates";
  public static readonly askChoice: string = "Give either --teammate or --provider. Only --provider takes --model, and --effort needs --model.";
  public static readonly askTeammateMissing: string = "The teammate is no longer available.";
  public static readonly askTeammateMissingCode: string = "TeammateNotFound";
  public static readonly askCommand: string = "teamrun.ask";
  public static readonly askInput: string = "Give - and pipe the question to standard input.";
  public static readonly sendCommand: string = "teamrun.send";
  public static readonly chatCommand: string = "teamrun.chat";
  public static readonly cancelCommand: string = "teamrun.cancel";
  public static readonly approvalsCommand: string = "teamrun.listApprovals";
  public static readonly readCutCommand: string = "teamrun.readCut";
  public static readonly readContentCommand: string = "teamrun.readContent";
  public static readonly commandLine: string = "teamrun teamrun";
  public static readonly readCutName: string = "read-cut";
  public static readonly readContentName: string = "read-content";
  public static readonly shellQuote: string = "'";
  public static readonly shellQuoteInside: string = "'\\''";
  public static readonly powerShellQuoteInside: string = "''";
  public static readonly windowsPlatform: string = "win32";
  public static readonly providersCommand: string = "teamrun.listProviders";
  public static readonly checkProviderCommand: string = "teamrun.checkProvider";
  public static readonly addProviderCommand: string = "teamrun.addProvider";
  public static readonly removeProviderCommand: string = "teamrun.removeProvider";
  public static readonly modelsCommand: string = "teamrun.listModels";
  public static readonly openFolderCommand: string = "teamrun.openFolder";
  public static readonly forgetProjectCommand: string = "teamrun.forgetProject";
  public static readonly moveChatCommand: string = "teamrun.moveChat";
  public static readonly searchCommand: string = "teamrun.search";
  public static readonly rewindCommand: string = "teamrun.rewind";
  public static readonly liveCheckCommand: string = "teamrun.liveCheck";
  public static readonly teammatesCommand: string = "teamrun.listTeammates";
  public static readonly moveTeammatesCommand: string = "teamrun.moveTeammates";
  public static readonly flagForPersonCommand: string = "teamrun.flagForPerson";
  public static readonly removeFlagCommand: string = "teamrun.removeFlag";
  public static readonly ownSettingsCommand: string = "teamrun.ownSettings";
  public static readonly lineValue: string = "line";
  public static readonly answerValue: string = "answer";
  public static readonly flagIdValue: string = "flagId";
  public static readonly outsideTurn: string = "Only a teammate's running turn can run this command.";

  public static readonly projectValue: string = "project";
  public static readonly projectIdValue: string = "projectId";
  public static readonly chatIdValue: string = "chatId";
  public static readonly titleValue: string = "title";
  public static readonly beforeValue: string = "before";
  public static readonly limitValue: string = "limit";
  public static readonly textValue: string = "text";
  public static readonly teammateValue: string = "teammate";
  public static readonly teammateIdsValue: string = "teammateIds";
  public static readonly chatValue: string = "chat";
  public static readonly kindValue: string = "kind";
  public static readonly modelValue: string = "model";
  public static readonly effortValue: string = "effort";
  public static readonly providerValue: string = "provider";
  public static readonly pendingValue: string = "pending";
  public static readonly providerIdValue: string = "providerId";
  public static readonly callerValue: string = "caller";
  public static readonly labelValue: string = "label";
  public static readonly folderValue: string = "folder";
  public static readonly messageIdValue: string = "messageId";
  public static readonly pathValue: string = "path";
  public static readonly detailValue: string = "detail";
  public static readonly offsetValue: string = "offset";
  public static readonly lengthValue: string = "length";
  public static readonly contentLength: number = 1_048_576;
  public static readonly restoreFilesValue: string = "restoreFiles";
  public static readonly promptValue: string = "prompt";

  public static readonly notFoundCode: string = "NotFound";
  public static readonly nothingWorking: string = "No reply or helper was working in the chat.";
  public static readonly nothingStopped: string = "Nothing was stopped: what worked had already ended or was being stopped.";
  public static readonly andSeparator: string = " and ";
  public static readonly inputArgument: string = "-";
  public static readonly homePattern: RegExp = /^~(?=$|[\\/])/u;
  public static readonly byteOrderMarkPattern: RegExp = /^\uFEFF/;
  public static readonly windowsLineSeparator: string = "\r\n";
  public static readonly lineBreakPattern: RegExp = /[\n\v\f\r\u0085\u2028\u2029]/u;
  public static readonly finalLineSeparatorPattern: RegExp = /\n$/;
  public static readonly emptyInput: string = "The message read from standard input is empty.";
  public static readonly terminalInput: string = "- reads the message from standard input, which is a terminal here: "
    + "pipe the message in, such as from a quoted here-document (<<'EOF', the message, then EOF).";
  public static readonly retiredReplyValues: readonly string[] = [Resources.kindValue, Resources.providerValue, Resources.modelValue, Resources.effortValue];
  public static readonly replyValuesRetired: string = "A teammate answers with its own provider, model and effort, without --kind, --provider, --model and --effort: "
    + "write @name in the message, which also adds the teammate to the chat, or choose one who is already in it with --teammate.";
  public static readonly methodFailureName: string = "MethodFailureException";
  public static readonly failureField: string = "failure";
  public static readonly conflictCode: string = "Conflict";
  public static readonly teammatesField: string = "teammates";
  public static readonly replyingField: string = "replying";
  public static readonly mainFolderField: string = "mainFolder";
  public static readonly idField: string = "id";
  public static readonly nameField: string = "name";
  public static readonly roleField: string = "role";
  public static readonly harnessField: string = "harness";
  public static readonly providerField: string = "provider";
  public static readonly kindField: string = "kind";
  public static readonly labelField: string = "label";
  public static readonly emailField: string = "email";
  public static readonly userNameField: string = "userName";
  public static readonly planField: string = "plan";
  public static readonly organizationField: string = "organization";
  public static readonly modelField: string = "model";
  public static readonly effortField: string = "effort";
  public static readonly speedField: string = "speed";
  public static readonly modeField: string = "mode";
  public static readonly planFirstField: string = "planFirst";
  public static readonly teammateIdField: string = "teammateId";
  public static readonly settingsField: string = "settings";
  public static readonly chatSettingsField: string = "chatSettings";
  public static readonly setInChatField: string = "setInChat";
  public static readonly unavailableModelField: string = "unavailableModel";
  public static readonly ranField: string = "ran";
  public static readonly defaultTeammate: string = "default teammate";
  public static readonly inChatMark: string = "in this chat";
  public static readonly unavailableModelMark: string = "no longer offered";
  public static readonly planFirstSetting: string = "plan first";
  public static readonly chatsField: string = "chats";
  public static readonly titleField: string = "title";
  public static readonly answeringField: string = "answering";
  public static readonly usageField: string = "usage";
  public static readonly chatIdField: string = "chatId";
  public static readonly inputTokensField: string = "inputTokens";
  public static readonly outputTokensField: string = "outputTokens";
  public static readonly costUsdField: string = "costUsd";
  public static readonly contextTokensField: string = "contextTokens";
  public static readonly contextWindowField: string = "contextWindowTokens";
  public static readonly planWindowsField: string = "planWindows";
  public static readonly planStopsField: string = "planStops";
  public static readonly usageResetsField: string = "usageResets";
  public static readonly poolField: string = "pool";
  public static readonly resetsAtField: string = "resetsAt";
  public static readonly unknownReset: string = "no reset time reported";
  public static readonly modelsField: string = "models";
  public static readonly chosenContextWindowField: string = "contextWindow";
  public static readonly contextWindowsField: string = "contextWindows";
  public static readonly organizationsField: string = "organizations";
  public static readonly departmentField: string = "department";
  public static readonly managerField: string = "manager";
  public static readonly deletedProvider: string = "(deleted provider)";
  public static readonly contextWindowLabel: string = "context window";
  public static readonly noChats: string = "no chats";
  public static readonly chatsLabel: string = "chats: ";
  public static readonly answeringState: string = "answering";
  public static readonly detailIndent: string = "  ";
  public static readonly modelsUnread: string = `${Resources.detailIndent}models: unread, as the provider didn't answer`;
  public static readonly modelsNotListed: string = `${Resources.detailIndent}models: none listed yet`;
  public static readonly teammatesLabel: string = "teammates: ";
  public static readonly nameListSeparator: string = ", ";
  public static readonly noTeammates: string = "no teammates";
  public static readonly mainFolderLabel: string = "main folder: ";
  public static readonly noMainFolder: string = "no main folder";
  public static readonly extraFoldersLabel: string = "extra folders: ";
  public static readonly replyingState: string = "replying";
  public static readonly idleState: string = "idle";
  public static readonly effortsLabel: string = "efforts: ";
  public static readonly noEfforts: string = "no efforts";
  public static readonly defaultModel: string = "default";
  public static readonly maximumSearchLimit: number = 100;
  public static readonly searchLimitOutOfRange: string = "--limit takes a whole number from 1 to 100.";
  public static readonly titleHit: string = "in the title";
  public static readonly sessionKept: string = "The provider's session continues from there.";
  public static readonly sessionRestarted: string = "The next reply starts a fresh provider session.";
  public static readonly liveCheckTitle: string = "Live check";
  public static readonly liveCheckIdLength: number = 8;
  public static readonly liveCheckPollMilliseconds: number = 500;
  public static readonly liveCheckFailedCode: string = "LiveCheckFailed";
  public static readonly liveCheckNoReply: string = "The runtime started no reply for the live check's message.";
  public static readonly liveCheckReplyGone: string = "The live check's reply is gone: its chat was deleted while the reply ran.";
  public static readonly openReplyStatuses: readonly MessageStatus[] = [MessageStatus.Pending, MessageStatus.Running, MessageStatus.AwaitingApproval];
  public static readonly chatPrompt: string = "> ";
  public static readonly abortEvent: string = "abort";
  public static readonly stopMilliseconds: number = 4_000;
  public static readonly replyAwaitsApproval: string = "[The reply is waiting for an approval in the app.]";
  public static readonly liveCheckEndStatuses: readonly MessageStatus[] = [MessageStatus.AwaitingApproval, MessageStatus.Completed, MessageStatus.Failed,
    MessageStatus.Moved, MessageStatus.Cancelled, MessageStatus.Interrupted];
  public static readonly promptField: string = "prompt";
  public static readonly statusField: string = "status";
  public static readonly textField: string = "text";
  public static readonly errorField: string = "error";
  public static readonly durationField: string = "durationMilliseconds";

  public static formatCallerArguments(pid: number): readonly string[] {
    const query = `SELECT ParentProcessId, CommandLine FROM Win32_Process WHERE ProcessId=${pid} AND Name='cmd.exe'`;
    const launcher = String.raw`^(?:"[^"]+"|\S+)(?:\s+/[dsq])*\s+/c\s+"?(?:"(?:[^"]*[\\/])?teamrun(?:\.cmd)?"|(?:[^\s"]*[\\/])?teamrun(?:\.cmd)?)(?=\s|$)`;
    return ["-NoProfile", "-NonInteractive", "-Command",
      "$ErrorActionPreference='Stop'; $cim=[Microsoft.Management.Infrastructure.CimSession]::Create([NullString]::Value); " +
      `try { foreach ($p in $cim.QueryInstances('root/cimv2','WQL',"${query}")) { ` +
      `if ($p.CimInstanceProperties['CommandLine'].Value -match '${launcher}') { $p.CimInstanceProperties['ParentProcessId'].Value } } } ` +
      "finally { $cim.Dispose() }"];
  }

  public static formatProcessExecutable(pid: number): string {
    return `/proc/${pid}/exe`;
  }

  public static formatProcessStat(pid: number): string {
    return `/proc/${pid}/stat`;
  }

  public static formatQualifiedName(name: string): string {
    return `${Resources.moduleId}${Resources.nameSeparator}${name.charAt(0).toLowerCase()}${name.slice(1)}`;
  }

  public static formatNotAList(method: string): string {
    return `The runtime part answered ${method} with something other than a list.`;
  }

  public static formatNotAWholeNumber(name: string): string {
    return `--${name} takes a whole number.`;
  }

  public static formatFolderNotFound(folder: string): string {
    return `No folder is at ${folder}.`;
  }

  public static formatTeammateNotFound(name: string): string {
    return `No teammate is named ${name}.`;
  }

  public static formatProviderNotFound(id: string): string {
    return `No provider has the id ${id}.`;
  }

  public static formatList(lines: readonly string[]): string {
    return lines.length === 0 ? Resources.emptyList : lines.join(Resources.lineSeparator);
  }

  public static formatProject(project: Project): string {
    return [project.id, project.name, project.rootPath].join(Resources.columnSeparator);
  }

  public static formatChat(chat: Chat, mainFolder: string | null, teammates: readonly string[], replying: boolean): string {
    const names = teammates.length === 0 ? Resources.noTeammates : `${Resources.teammatesLabel}${teammates.join(Resources.nameListSeparator)}`;
    const main = Object.isNull(mainFolder) ? Resources.noMainFolder : `${Resources.mainFolderLabel}${mainFolder}`;
    const extra = chat.extraFolders.length === 0 ? [] : [`${Resources.extraFoldersLabel}${chat.extraFolders.join(Resources.nameListSeparator)}`];
    const state = [replying ? Resources.replyingState : Resources.idleState, ...chat.isArchived ? [Resources.archivedState] : []];
    return [chat.id, chat.title, names, ...state, main, ...extra].join(Resources.columnSeparator);
  }

  public static formatChatStarted(chat: Chat): string {
    return `Started chat ${chat.id}: ${chat.title}`;
  }

  public static formatFlagged(flag: PersonFlag): string {
    return `Flagged for the person as ${flag.id}: ${flag.line}`;
  }

  public static formatFlagRemoved(flagId: string): string {
    return `Removed flag ${flagId}.`;
  }

  public static formatChatRenamed(chat: Chat): string {
    return `Renamed chat ${chat.id}: ${chat.title}`;
  }

  public static formatChatArchived(chatId: string): string {
    return `Archived chat ${chatId}.`;
  }

  public static formatChatUnarchived(chatId: string): string {
    return `Took chat ${chatId} back from the archive.`;
  }

  public static formatChatDeleted(chatId: string): string {
    return `Deleted chat ${chatId}.`;
  }

  public static formatProjectOpened(project: Project): string {
    return `Opened project ${project.id}: ${project.name} (${project.rootPath})`;
  }

  public static formatProjectForgotten(projectId: string): string {
    return `Forgot project ${projectId} and deleted its chats.`;
  }

  public static formatChatMoved(chat: Chat, projectId: string): string {
    return `Moved chat ${chat.id} to project ${projectId}: ${chat.title}`;
  }

  public static formatSearchHit(hit: ChatSearchHit): string {
    const found = Object.isNull(hit.sequence) ? Resources.titleHit : `#${hit.sequence}: ${hit.snippet}`;
    return [hit.chatId, hit.title, found].join(Resources.columnSeparator);
  }

  public static formatRewound(result: ChatRewindResult): string {
    const removed = result.removedMessageIds.length;
    const messages = removed === 1 ? "1 message" : `${removed} messages`;
    const files = Object.isNull(result.restoredFiles) ? "no files restored" : result.restoredFiles === 1 ? "1 file restored" : `${result.restoredFiles} files restored`;
    const rewound = `Removed ${messages}; ${files}. ${result.sessionKept ? Resources.sessionKept : Resources.sessionRestarted}`;
    return Object.isNull(result.restoreRefusal) ? rewound : `${rewound}${Resources.lineSeparator}${result.restoreRefusal}`;
  }

  public static formatLiveCheckPassed(provider: Provider, text: string): string {
    return `${provider.label} (${provider.kind}) answered: ${text}`;
  }

  public static formatLiveCheckFailed(provider: Provider, status: MessageStatus, error: string): string {
    const named = `${provider.label} (${provider.kind})`;
    if (status === MessageStatus.AwaitingApproval)
      return `${named} asked for an approval, which only the window answers, so the live check stopped its reply.`;
    return error.length === 0 ? `The reply of ${named} ended ${status}.` : `The reply of ${named} ended ${status}: ${error}`;
  }

  public static formatReason(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  public static formatLiveCheckTeammate(id: string): string {
    return `${Resources.liveCheckTitle} ${id.slice(0, Resources.liveCheckIdLength)}`;
  }

  public static formatLiveCheckLeft(text: string, chatId: string | null, teammate: string): string {
    return [text, ...Object.isNull(chatId) ? [] : [`The live check's chat ${chatId} stays; delete-chat ${chatId} removes it.`],
      `Its teammate ${teammate} stays; delete it in TeamRun, under Teammates.`].join(Resources.lineSeparator);
  }

  public static formatMessage(message: Message, status: string, author: string, period: string, text: string): string {
    return `#${message.sequence} ${author} (${status}), ${period}: ${text}`;
  }

  public static formatSteeredStatus(status: string, into: number | null): string {
    return `${status}, came in during ${Object.isNull(into) ? "an earlier reply" : `#${into}`}`;
  }

  public static formatSteerElsewhere(sequence: number): string {
    return `[#${sequence} came in here, during this reply]`;
  }

  public static formatPeriod(start: string, end: string | null): string {
    const from = new Date(start);
    const text = Resources.messageTime.formatRange(from, Object.isNull(end) ? from : new Date(end));
    return text.replace(Resources.anySpacePattern, Resources.wordSeparator);
  }

  public static formatReplyHeader(author: string): string {
    return `${author}:`;
  }

  public static formatReplyClipped(messageId: string, sequence: number, clip: ContentClip, powerShell: boolean): string {
    return `[The reply's text is cut to its start; it has ${clip.length.toLocaleString("en-US")} characters. `
      + `Read them with ${Resources.formatReadContent(messageId, sequence, clip.path, powerShell)}.]`;
  }

  public static formatStopFailed(error: unknown): string {
    return `[Couldn't stop the reply: ${Resources.formatReason(error)}]`;
  }

  public static formatReplyEnded(status: MessageStatus): string {
    return `[The reply ended as ${status}.]`;
  }

  public static formatChatEnded(count: number): string {
    return count === 1 ? "Chat ended after 1 message." : `Chat ended after ${count.toLocaleString("en-US")} messages.`;
  }

  public static formatClippedText(text: string, messageId: string, sequence: number, clip: ContentClip, powerShell: boolean): string {
    return `${text} [showing the first ${text.length.toLocaleString("en-US")} of ${clip.length.toLocaleString("en-US")} characters of detail ${String(sequence)}; `
      + `read the rest with ${Resources.formatReadContent(messageId, sequence, clip.path, powerShell)}]`;
  }

  public static formatReadContent(messageId: string, sequence: number, path: string, powerShell: boolean): string {
    return Resources.formatReadCommand(Resources.readContentName, messageId, sequence, path, powerShell);
  }

  public static formatReadCut(messageId: string, sequence: number, path: string, powerShell: boolean): string {
    return Resources.formatReadCommand(Resources.readCutName, messageId, sequence, path, powerShell);
  }

  public static formatShellArgument(value: string, powerShell: boolean): string {
    const inside = powerShell ? Resources.powerShellQuoteInside : Resources.shellQuoteInside;
    return `${Resources.shellQuote}${value.replaceAll(Resources.shellQuote, inside)}${Resources.shellQuote}`;
  }

  public static formatClipNote(messageId: string, sequence: number, clip: ContentClip, powerShell: boolean): string {
    return `[detail ${String(sequence)} shows the start of the ${clip.length.toLocaleString("en-US")} characters at ${clip.path}; `
      + `read them with ${Resources.formatReadContent(messageId, sequence, clip.path, powerShell)}]`;
  }

  private static formatReadCommand(name: string, messageId: string, sequence: number, path: string, powerShell: boolean): string {
    return `${Resources.commandLine} ${name} ${messageId} ${Resources.formatShellArgument(path, powerShell)} --detail ${String(sequence)}`;
  }

  public static formatContentRange(range: ContentRange, offset: number): string {
    const next = range.isEnd ? "This is the end." : `Read on with --offset ${String(range.next)}.`;
    return `${range.text}\n[characters ${offset.toLocaleString("en-US")} to ${range.next.toLocaleString("en-US")}. ${next}]`;
  }

  public static formatCutNote(messageId: string, sequence: number, cut: ContentClip, powerShell: boolean): string {
    return `[detail ${String(sequence)} shows the first entries of the ${cut.length.toLocaleString("en-US")} at ${cut.path}; `
      + `read them with ${Resources.formatReadCut(messageId, sequence, cut.path, powerShell)}]`;
  }

  public static formatCutRange(range: CutRange, offset: number, messageId: string, sequence: number, powerShell: boolean): string {
    const reads = range.clips.map(t => Resources.formatReadContent(messageId, sequence, t.path, powerShell)).join(Resources.listSeparator);
    const clipped = range.clips.length === 0 ? String.empty : ` Its long strings show their first characters; read them with ${reads}.`;
    const next = range.isEnd ? "This is the end." : `Read on with --offset ${String(range.next)}.`;
    return `${JSON.stringify(range.value)}\n[entries ${offset.toLocaleString("en-US")} to ${(range.next - 1).toLocaleString("en-US")}.${clipped} ${next}]`;
  }

  public static formatSender(sender: MessageSender, title: string | null): string {
    const name = Object.isNull(sender.teammateId) ? `the default teammate (${sender.name})` : `@${sender.name}`;
    return Object.isNull(title) ? `${name} in a deleted chat (${sender.chatId})` : `${name} in chat ${JSON.stringify(title)} (${sender.chatId})`;
  }

  public static formatSent(result: MessageSendResult): string {
    const sent = `Sent message ${result.sent.id}; replies: ${Resources.formatIds(result.replies.map(t => t.id))}`;
    const notes = result.sent.details.filter(t => t.kind === DetailKind.Note).map(t => t.text);
    return [sent, ...notes].join(Resources.lineSeparator);
  }

  public static formatOutcome({ result, waiting }: MessageSendOutcome): string {
    return [...Object.isNull(result) ? [] : [Resources.formatSent(result)], ...Object.isNull(waiting) ? [] : [Resources.formatWaiting(waiting)]]
      .join(Resources.lineSeparator);
  }

  public static formatWaiting(waiting: WaitingMessage): string {
    return `Message ${waiting.id} waits; it goes once the running reply ends.`;
  }

  public static formatStopped(replies: readonly ChatStoppedReply[]): string {
    const cancelled = replies.filter(t => !t.helpersOnly).map(t => t.reply);
    const helped = replies.filter(t => t.helpersOnly).map(t => t.reply);
    const parts = [
      ...cancelled.length === 0 ? [] : [Resources.formatReplies(cancelled)],
      ...helped.length === 0 ? [] : [`the helpers of ${Resources.formatReplies(helped)}`]
    ];
    return `Stopped ${parts.join(Resources.andSeparator)}.`;
  }

  private static formatReplies(replies: readonly Message[]): string {
    return `the ${replies.length === 1 ? "reply" : "replies"} ${Resources.formatIds(replies.map(t => t.id))}`;
  }

  public static formatApproval(approval: Approval): string {
    const options = approval.options.map(t => `${t.id} (${t.label})`).join(Resources.listSeparator);
    return [approval.id, approval.status, approval.summary, options].join(Resources.columnSeparator);
  }

  public static formatProvider(provider: Provider): string {
    return [provider.id, provider.kind, provider.label, provider.enabled ? provider.authStatus : Resources.providerDisabled].join(Resources.columnSeparator);
  }

  public static formatProviderAdded(provider: Provider): string {
    return `Added provider ${provider.id}: ${provider.label} (${provider.kind})`;
  }

  public static formatProviderRemoved(providerId: string): string {
    return `Removed provider ${providerId}.`;
  }

  public static formatModel(model: ProviderModel): string {
    const levels = model.effortLevels ?? [];
    const efforts = levels.length === 0 ? Resources.noEfforts : `${Resources.effortsLabel}${levels.join(Resources.listSeparator)}`;
    return [model.id, model.displayName, efforts, ...model.isDefault ? [Resources.defaultModel] : []].join(Resources.columnSeparator);
  }

  public static publicRoleOf(teammate: Teammate): string | null {
    return teammate.role?.split(Resources.lineBreakPattern)[0] ?? null;
  }

  public static formatTeammate(teammate: Teammate, provider: Provider | null, chats: readonly Chat[], answering: boolean): string {
    const account = Object.isNull(provider) ? null : ProviderIdentity.describeAccount(provider.authStatus, provider.identity);
    const named = Object.isNull(provider) ? Resources.deletedProvider : Object.isNull(account) ? provider.label : `${provider.label} (${account})`;
    const joined = chats.length === 0 ? Resources.noChats : `${Resources.chatsLabel}${chats.map(t => `${t.title} (${t.id})`).join(Resources.listSeparator)}`;
    const own = [Resources.formatSetting(Resources.providerField, named, []), ...Resources.formatOwn(teammate, null)].join(Resources.listSeparator);
    const columns = [teammate.id, teammate.name, teammate.harness, own, joined,
      answering ? Resources.answeringState : Resources.idleState].join(Resources.columnSeparator);
    const role = Resources.publicRoleOf(teammate);
    return Object.isNull(role) ? columns : `${columns}${Resources.lineSeparator}${Resources.detailIndent}role: ${role}`;
  }

  private static formatOwn(teammate: Teammate, contextWindow: number | null): readonly string[] {
    const own = new RequestedSettings(teammate.harness, teammate.model, teammate.effort, teammate.speed, teammate.mode, false, contextWindow);
    return Resources.formatRequested(own, [], false);
  }

  public static formatSetting(name: string, value: string, marks: readonly string[]): string {
    return `${name} ${value}${marks.length === 0 ? "" : ` (${marks.join(Resources.listSeparator)})`}`;
  }

  public static formatRequested(requested: RequestedSettings, chosen: readonly string[], unavailableModel: boolean): readonly string[] {
    const window = requested.contextWindow;
    const settings = [
      new NamedSetting(Resources.modelField, Resources.modelField, requested.model),
      new NamedSetting(Resources.effortField, Resources.effortField, requested.effort),
      new NamedSetting(Resources.speedField, Resources.speedField, requested.speed),
      new NamedSetting(Resources.chosenContextWindowField, Resources.contextWindowLabel, Object.isNull(window) ? null : ProviderContextWindows.nameOf(window)),
      new NamedSetting(Resources.modeField, Resources.modeField, requested.mode)
    ];
    const formatted = settings.flatMap(t => Object.isNull(t.value) ? [] : [Resources.formatSetting(t.label, t.value, [
      ...chosen.includes(t.field) ? [Resources.inChatMark] : [], ...unavailableModel && t.field === Resources.modelField ? [Resources.unavailableModelMark] : []
    ])]);
    return requested.planFirst ? [...formatted, Resources.planFirstSetting] : formatted;
  }

  public static formatReplySettings(name: string, provider: string, settings: ChatReplySettings): string {
    const marks = settings.isChosen(Resources.providerField) ? [Resources.inChatMark] : [];
    const next = [Resources.formatSetting(Resources.providerField, provider, marks),
      ...Resources.formatRequested(settings.requested, settings.chosen, settings.unavailableModel)].join(Resources.listSeparator);
    const ran = settings.ran;
    return `${Resources.detailIndent}${name}: ${next}${Object.isNull(ran) ? "" : `; last ran ${Resources.formatRan(ran)}`}`;
  }

  private static formatRan(ran: ChatMemberSettings): string {
    return Resources.formatRequested(new RequestedSettings(Resources.ranField, ran.model, ran.effort), [], false).join(Resources.listSeparator);
  }

  public static formatChatSettings(title: string, settings: ChatReplySettings, provider: string): string {
    const requested = settings.requested;
    const chosen = new RequestedSettings(requested.kind, settings.isChosen(Resources.modelField) ? requested.model : null,
      settings.isChosen(Resources.effortField) ? requested.effort : null, settings.isChosen(Resources.speedField) ? requested.speed : null,
      settings.isChosen(Resources.modeField) ? requested.mode : null);
    const named = [...settings.isChosen(Resources.providerField) ? [Resources.formatSetting(Resources.providerField, provider, [])] : [],
      ...Resources.formatRequested(chosen, [], false)];
    return `${Resources.detailIndent}in ${title} (${settings.chatId}) instead: ${named.join(Resources.listSeparator)}`;
  }

  public static formatOwnSettings(teammate: Teammate, provider: string): string {
    const own = [Resources.formatSetting(Resources.providerField, provider, []), ...Resources.formatOwn(teammate, teammate.contextWindow)]
      .join(Resources.listSeparator);
    const role = Resources.publicRoleOf(teammate);
    return `${teammate.name}'s own: ${own}${Object.isNull(role) ? "" : `; role: ${role}`}`;
  }

  public static formatRunningSettings(settings: RunningSettings): string {
    const named = [Object.isNull(settings.model) ? null : Resources.formatSetting(Resources.modelField, settings.model, []),
      Object.isNull(settings.effort) ? null : Resources.formatSetting(Resources.effortField, settings.effort, []),
      Object.isNull(settings.speed) ? null : Resources.formatSetting(Resources.speedField, settings.speed, []),
      Object.isNull(settings.mode) ? null : Resources.formatSetting(Resources.modeField, settings.mode, [])].filter(t => !Object.isNull(t));
    return [Resources.formatSetting(Resources.providerField, settings.provider, []), ...named].join(Resources.listSeparator);
  }

  public static formatTeammateUsage(chatTitle: string | null, reply: TeammateUsage): string | null {
    const usage = reply.usage;
    const parts = [
      Object.isNull(usage.inputTokens) ? null : `${usage.inputTokens} input tokens`,
      Object.isNull(usage.outputTokens) ? null : `${usage.outputTokens} output tokens`,
      Object.isNull(usage.costUsd) ? null : `$${usage.costUsd.toFixed(4)}`,
      Object.isNull(usage.context) ? null : `context ${usage.context.usedTokens} of ${usage.context.windowTokens} tokens`
    ].filter((t): t is string => !Object.isNull(t));
    if (parts.length === 0)
      return null;
    const chat = Object.isNull(chatTitle) ? `chat ${reply.chatId}` : `${chatTitle} (${reply.chatId})`;
    return `${Resources.detailIndent}last reply in ${chat}: ${parts.join(Resources.listSeparator)}`;
  }

  public static formatTeammatePlace(organization: string, department: string | null, manager: string | null): string {
    return `${Resources.detailIndent}in ${organization}: ${Object.isNull(department) ? "no department" : `the ${department} department`}, `
      + `reports to ${manager ?? "the person"}`;
  }

  public static formatContextWindow(chosen: number | null, windows: ProviderContextWindows | null): string | null {
    if (Object.isNull(chosen) && Object.isNull(windows))
      return null;
    const named = Object.isNull(chosen) ? "the provider's own" : ProviderContextWindows.nameOf(chosen);
    return `${Resources.detailIndent}context window: ${named}${Object.isNull(windows) ? "" : Resources.formatWindowBounds(windows)}`;
  }

  private static formatWindowBounds(windows: ProviderContextWindows): string {
    const minimum = windows.minimum;
    const maximum = windows.maximum;
    if (Object.isNull(maximum))
      return Object.isNull(minimum) ? ", the model allows any size" : `, the model allows ${ProviderContextWindows.nameOf(minimum)} or more`;
    return Object.isNull(minimum) ? `, the model allows up to ${ProviderContextWindows.nameOf(maximum)}`
      : `, the model allows ${ProviderContextWindows.nameOf(minimum)} to ${ProviderContextWindows.nameOf(maximum)}`;
  }

  public static formatListedModel(model: ProviderModel): string {
    return `${Resources.detailIndent}model: ${Resources.formatModel(model)}`;
  }

  public static formatPlans(plans: readonly PlanUsage[], pools: readonly LimitPool[] = []): string {
    const described = plans.flatMap(t => {
      const pool = pools.find(u => u.id === t.pool)?.displayName;
      const stopped = t.stoppedWindow;
      const last = Object.isNull(stopped) || t.windows.includes(stopped) ? [] : [[pool, stopped.name, `${stopped.percent}% used when last read`]];
      const stop = [pool, stopped?.name, "used up,", Object.isNull(t.usedUpUntil) ? Resources.unknownReset : `resets ${t.usedUpUntil}`];
      return [...t.usedUp ? [stop] : [], ...last, ...t.windows.map(u => [pool, u.name, Object.isNull(u.usedPercent) ? undefined : `${u.usedPercent}% used`])];
    });
    return `${Resources.detailIndent}plan: ${described.map(t => t.filter(u => !Object.isUndefined(u)).join(" ")).join(Resources.listSeparator)}`;
  }

  public static formatUsageResets(resets: UsageResets): string {
    const known = resets.known.map(t => Object.isNull(t.expiresAt) ? t.kind : `${t.kind}, ends ${t.expiresAt}`);
    return `${Resources.detailIndent}free resets: ${resets.available}${known.length === 0 ? "" : ` (${known.join("; ")})`}`;
  }

  public static planStopsOf(plans: readonly PlanUsage[]): readonly JsonObject[] {
    return plans.filter(t => t.usedUp).map(t => ({ [Resources.poolField]: t.pool, [Resources.resetsAtField]: t.usedUpUntil }));
  }

  private static formatIds(ids: readonly string[]): string {
    return ids.length === 0 ? Resources.emptyList : ids.join(Resources.listSeparator);
  }
}
