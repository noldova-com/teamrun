/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import type {
  ChatPlaceParams,
  ChatSessionResetParams,
  ChatMemberSettingsParams,
  ConversationMember,
  ConversationCreateParams,
  OrganizationReportParams,
  OrganizationChat,
  Project,
  AttachmentContent,
  AttachmentInput,
  AttachmentReadParams,
  Draft,
  MessageAttachment,
  Approval,
  BackgroundTask,
  ApprovalDecideParams,
  Conversation,
  CommandStartParams,
  ConversationIdParams,
  ConversationResponderParams,
  ConversationRewindParams,
  ConversationRewindResult,
  ChatRewindScope,
  LinkedPaths,
  Message,
  MessageIdParams,
  MessageSendParams,
  MessageSendResult,
  McpToolCallParams,
  McpToolListParams,
  SubAgent,
  SubAgentStartParams,
  SubAgentStopParams,
  SubAgentWaitParams,
  SubAgentWaitResult,
  ChatIdParams,
  WaitingMessage,
  WaitingMessageAddParams,
  WaitingMessageEditParams,
  WaitingMessageIdParams,
  WaitingMessagesPayload,
  WrittenImageReadParams
} from "@noldova/teamrun.protocol";

import type { IOpenedFile } from "./i-opened-file.js";

export interface IConversationEngine {
  prepareAttachment(input: AttachmentInput): MessageAttachment;
  prepareOpenedAttachmentAsync(input: AttachmentInput, source: IOpenedFile): Promise<MessageAttachment>;
  refuseRaisedModeAsync(params: MessageSendParams): Promise<void>;
  discardAttachment(attachment: MessageAttachment): void;
  readAttachmentAsync(params: AttachmentReadParams, draft: Draft | null): Promise<AttachmentContent>;
  locateAttachmentAsync(params: AttachmentReadParams, draft: Draft | null): Promise<MessageAttachment>;
  hasAttachmentAsync(params: AttachmentReadParams): Promise<boolean>;
  listLinkedFolders(params: LinkedPaths): Promise<LinkedPaths>;
  readWrittenImageAsync(params: WrittenImageReadParams): Promise<AttachmentContent>;
  locateWrittenImageAsync(params: WrittenImageReadParams): Promise<MessageAttachment>;
  sendAsync(params: MessageSendParams, signal?: AbortSignal): Promise<MessageSendResult>;
  cancelAsync(params: MessageIdParams): Promise<Message>;
  approvePlanAsync(params: MessageIdParams): Promise<MessageSendResult>;
  cancelConversationAsync(params: ConversationIdParams): Promise<readonly Message[]>;
  addWaitingAsync(params: WaitingMessageAddParams, fromOutside?: boolean): Promise<WaitingMessage>;
  listWaitingAsync(params: ChatIdParams): Promise<WaitingMessagesPayload>;
  editWaitingAsync(params: WaitingMessageEditParams, fromOutside?: boolean): Promise<WaitingMessage>;
  removeWaitingAsync(params: WaitingMessageIdParams): Promise<void>;
  sendWaitingNowAsync(params: WaitingMessageIdParams): Promise<WaitingMessage>;
  setResponderAsync(params: ConversationResponderParams): Promise<Conversation>;
  forgetAsync(conversationIds: readonly string[]): Promise<void>;
  forgetTeammate(teammateId: string, conversationId: string | null): void;
  planFirstAsync(conversationId: string): Promise<void>;
  decideAsync(params: ApprovalDecideParams): Promise<Approval>;
  rewindAsync(params: ConversationRewindParams): Promise<ConversationRewindResult>;
  rewindScopeAsync(params: ConversationRewindParams): Promise<ChatRewindScope>;
  releaseFolderAsync(conversationId: string): Promise<void>;
  releaseProjectAsync(project: Project): Promise<void>;
  countProjectCheckpointsAsync(project: Project): Promise<number | null>;
  openOrganizationChatAsync(chat: OrganizationChat): Promise<Conversation>;
  createChatAsync(params: ConversationCreateParams): Promise<Conversation>;
  placeChatAsync(params: ChatPlaceParams): Promise<Conversation>;
  resetSessionAsync(params: ChatSessionResetParams): Promise<Message>;
  setMemberSettingsAsync(params: ChatMemberSettingsParams): Promise<ConversationMember>;
  readOrganizationPlaceAsync(teammateId: string): Promise<readonly JsonObject[]>;
  openReportChatAsync(params: OrganizationReportParams): Promise<JsonObject>;
  requireNothingRunningAsync(conversationId: string, change: string): Promise<void>;
  sweepFoldersAsync(signal: AbortSignal): Promise<void>;
  listMcpToolsAsync(params: McpToolListParams, signal?: AbortSignal): Promise<readonly JsonObject[]>;
  callMcpToolAsync(params: McpToolCallParams, signal?: AbortSignal): Promise<JsonObject>;
  startSubAgentAsync(params: SubAgentStartParams): Promise<SubAgent>;
  waitSubAgents(params: SubAgentWaitParams): Promise<SubAgentWaitResult>;
  stopSubAgent(params: SubAgentStopParams): Promise<SubAgent>;
  startCommandAsync(params: CommandStartParams): Promise<BackgroundTask>;
}
