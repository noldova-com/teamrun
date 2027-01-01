/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import type { JsonObject } from "@noldova/context.json";
import type {
  AccountOrder,
  ChatArchiveParams,
  ChatPlaceParams,
  ChatRemindersPayload,
  ChatWork,
  OwnReminderCancelParams,
  OwnReminderListParams,
  PrivateFolder,
  PrivateFoldersParams,
  PrivateFoldersPayload,
  ReminderCancelParams,
  WorkCheck,
  WorkCheckChanges,
  WorkCheckOptions,
  WorkCheckSendBackParams,
  WorkChecksPayload,
  WorkCheckAcceptParams,
  WorkCheckStartParams,
  ChatSessionResetParams,
  ChatMemberSettingsParams,
  ChatMemberModeParams,
  ChatMember,
  ChatCreateParams,
  OrganizationReportParams,
  PersonAnswerParams,
  ReportCommandMoveParams,
  CommandMoveParams,
  CommandMoveResult,
  OrganizationChat,
  Project,
  Provider,
  ProviderIdParams,
  ProviderRemovalEffect,
  ProviderUpdateParams,
  AttachmentContent,
  AttachmentInput,
  AttachmentReadParams,
  Draft,
  MessageAttachment,
  Approval,
  BackgroundTask,
  ApprovalDecideParams,
  Chat,
  CommandStartParams,
  ChatIdParams,
  ChatListParams,
  ChatReplySettings,
  RunningSettings,
  RunningSettingsParams,
  ChatResponderParams,
  ChatRewindParams,
  ChatRewindResult,
  ChatRewindScope,
  ChatStoppedReply,
  LinkedFolderListParams,
  LinkedFileReadParams,
  LinkedFile,
  LinkedPaths,
  Message,
  MessageIdParams,
  MessageIdsParams,
  MessageSendParams,
  MessageSendOutcome,
  MessageSendResult,
  McpToolCallParams,
  McpToolListParams,
  SubAgent,
  SubAgentStartParams,
  SubAgentStopParams,
  SubAgentWaitParams,
  SubAgentWaitResult,
  WaitingMessage,
  WaitingMessageAddParams,
  WaitingMessageEditParams,
  WaitingMessageIdParams,
  WaitingMessagesPayload,
  WaitingMessagesTaken,
  WaitingMessagesTakeParams,
  Teammate,
  TeammateUpdateParams,
  TeammateMoveResult,
  TeammateMoveToParams,
  WrittenImageReadParams
} from "@noldova/teamrun.protocol";

import type { IKnownModels } from "./i-known-models.js";
import type { IOpenedFile } from "./i-opened-file.js";
import type { UpdatedTeammate } from "../models/updated-teammate.js";

export interface IChatEngine {
  prepareAttachment(input: AttachmentInput): MessageAttachment;
  prepareOpenedAttachmentAsync(input: AttachmentInput, source: IOpenedFile): Promise<MessageAttachment>;
  discardAttachment(attachment: MessageAttachment): void;
  readAttachmentAsync(params: AttachmentReadParams, draft: Draft | null): Promise<AttachmentContent>;
  locateAttachmentAsync(params: AttachmentReadParams, draft: Draft | null): Promise<MessageAttachment>;
  hasAttachmentAsync(params: AttachmentReadParams): Promise<boolean>;
  listLinkedFolders(params: LinkedFolderListParams): Promise<LinkedPaths>;
  readLinkedFileAsync(params: LinkedFileReadParams): Promise<LinkedFile>;
  readWrittenImageAsync(params: WrittenImageReadParams): Promise<AttachmentContent>;
  locateWrittenImageAsync(params: WrittenImageReadParams): Promise<MessageAttachment>;
  sendAsync(params: MessageSendParams, signal?: AbortSignal, commandLine?: boolean): Promise<MessageSendResult>;
  sendOrQueueAsync(params: MessageSendParams, signal?: AbortSignal, commandLine?: boolean): Promise<MessageSendOutcome>;
  cancelAsync(params: MessageIdParams): Promise<Message>;
  steerWaitingAsync(params: MessageIdParams): Promise<Message>;
  moveCommandAsync(params: CommandMoveParams): Promise<Message>;
  moveReportCommandsAsync(params: ReportCommandMoveParams): Promise<CommandMoveResult>;
  answerPersonAsync(params: PersonAnswerParams): Promise<void>;
  takeWaitingAsync(params: WaitingMessagesTakeParams): Promise<WaitingMessagesTaken>;
  approvePlanAsync(params: MessageIdParams): Promise<MessageSendOutcome>;
  cancelChatAsync(params: ChatIdParams, senderToken?: string | null): Promise<readonly ChatStoppedReply[]>;
  takeUnsentBack(params: ChatIdParams, sendId?: string | null): void;
  stopRunningAsync(params: MessageIdsParams): Promise<readonly Message[]>;
  addWaitingAsync(params: WaitingMessageAddParams, fromOutside?: boolean, signal?: AbortSignal): Promise<WaitingMessage>;
  listWaitingAsync(params: ChatIdParams): Promise<WaitingMessagesPayload>;
  listRemindersAsync(params: ChatIdParams): Promise<ChatRemindersPayload>;
  cancelReminderAsync(params: ReminderCancelParams): Promise<ChatRemindersPayload>;
  listOwnRemindersAsync(params: OwnReminderListParams): Promise<ChatRemindersPayload>;
  listWorkChecksAsync(params: ChatIdParams): Promise<WorkChecksPayload>;
  readWorkCheckAsync(params: MessageIdParams): Promise<WorkCheckOptions>;
  readWorkCheckChangesAsync(params: MessageIdParams): Promise<WorkCheckChanges>;
  startWorkCheckAsync(params: WorkCheckStartParams): Promise<WorkCheck>;
  stopWorkCheckAsync(params: MessageIdParams): Promise<void>;
  acceptWorkCheckAsync(params: WorkCheckAcceptParams): Promise<WorkCheckChanges | null>;
  sendWorkBackAsync(params: WorkCheckSendBackParams): Promise<void>;
  listPrivateFoldersAsync(): Promise<PrivateFoldersPayload>;
  removePrivateFolderAsync(folder: PrivateFolder): Promise<void>;
  addPrivateFoldersAsync(params: PrivateFoldersParams): Promise<void>;
  keepPrivateFolderAsync(folder: PrivateFolder): Promise<void>;
  freePrivateFolderAsync(folder: PrivateFolder): Promise<void>;
  cancelOwnReminderAsync(params: OwnReminderCancelParams): Promise<ChatRemindersPayload>;
  editWaitingAsync(params: WaitingMessageEditParams, fromOutside?: boolean): Promise<WaitingMessage>;
  removeWaitingAsync(params: WaitingMessageIdParams): Promise<void>;
  sendWaitingNowAsync(params: WaitingMessageIdParams, fromOutside?: boolean): Promise<WaitingMessage>;
  setResponderAsync(params: ChatResponderParams): Promise<Chat>;
  goOnAsync(chatId: string, chosenId?: string | null): Promise<Chat>;
  listUsedTeammatesAsync(): Promise<readonly string[]>;
  setMemberModeAsync(params: ChatMemberModeParams): Promise<ChatMember>;
  passOnNotesAsync(): Promise<void>;
  releaseHeldAsync(): Promise<void>;
  forgetAsync(chatIds: readonly string[]): Promise<void>;
  forgetTeammate(teammateId: string, chatId: string | null): void;
  cancelCommandLaunches(chatId: string | null): void;
  cancelTeammateLaunches(teammateId: string): void;
  modeChanged(teammateId: string | null, chatId: string | null): void;
  planFirstRequested(chatId: string): void;
  regateAsync(teammateId: string, chatId: string | null): Promise<void>;
  restrict(chatId: string | null): void;
  restrictionEpochOf(chatId: string): number;
  planFirstAsync(chatId: string): Promise<void>;
  decideAsync(params: ApprovalDecideParams): Promise<Approval>;
  rewindAsync(params: ChatRewindParams): Promise<ChatRewindResult>;
  rewindScopeAsync(params: ChatRewindParams): Promise<ChatRewindScope>;
  releaseFolderAsync(chatId: string): Promise<void>;
  releaseProjectAsync(project: Project): Promise<void>;
  leaveFolderAsync<T>(chatId: string, change: (leavingAsync: (chat: Chat, transaction: SqlTransaction) => Promise<void>) => Promise<T>): Promise<T>;
  countProjectCheckpointsAsync(project: Project): Promise<number | null>;
  openOrganizationChatAsync(chat: OrganizationChat): Promise<Chat>;
  createChatAsync(params: ChatCreateParams): Promise<Chat>;
  placeChatAsync(params: ChatPlaceParams): Promise<Chat>;
  resetSessionAsync(params: ChatSessionResetParams): Promise<Message>;
  setMemberSettingsAsync(params: ChatMemberSettingsParams): Promise<ChatMember>;
  previewProviderRemovalAsync(params: ProviderIdParams): Promise<readonly ProviderRemovalEffect[]>;
  deleteProviderAsync(params: ProviderIdParams): Promise<void>;
  updateProviderAsync(params: ProviderUpdateParams): Promise<Provider>;
  updateTeammateAsync(params: TeammateUpdateParams, checked: Teammate): Promise<UpdatedTeammate>;
  listAccountOrdersAsync(): Promise<readonly AccountOrder[]>;
  saveAccountOrderAsync(order: AccountOrder): Promise<AccountOrder>;
  useAccountAsync(params: ProviderIdParams): Promise<AccountOrder>;
  moveTeammatesAsync(params: TeammateMoveToParams): Promise<readonly TeammateMoveResult[]>;
  readOrganizationPlaceAsync(teammateId: string): Promise<readonly JsonObject[]>;
  openReportChatAsync(params: OrganizationReportParams): Promise<JsonObject>;
  owesWake(chatId: string): boolean;
  readChatWorkAsync(params: ChatIdParams): Promise<ChatWork>;
  archiveChatAsync(params: ChatArchiveParams): Promise<Chat>;
  requireNothingRunningAsync(chatId: string, change: string): Promise<void>;
  sweepFoldersAsync(signal: AbortSignal): Promise<void>;
  listMcpToolsAsync(params: McpToolListParams, signal?: AbortSignal): Promise<readonly JsonObject[]>;
  callMcpToolAsync(params: McpToolCallParams, signal?: AbortSignal): Promise<JsonObject>;
  startSubAgentAsync(params: SubAgentStartParams): Promise<SubAgent>;
  waitSubAgents(params: SubAgentWaitParams): Promise<SubAgentWaitResult>;
  stopSubAgent(params: SubAgentStopParams): Promise<SubAgent>;
  startCommandAsync(params: CommandStartParams, signal?: AbortSignal): Promise<BackgroundTask>;
  runningReplyOf(senderToken: string): Message;
  listMembersAsync(params: ChatIdParams): Promise<readonly ChatMember[]>;
  listReplySettingsAsync(params: ChatListParams, models: IKnownModels): Promise<readonly ChatReplySettings[]>;
  readRunningSettingsAsync(params: RunningSettingsParams, models: IKnownModels): Promise<RunningSettings>;
}
