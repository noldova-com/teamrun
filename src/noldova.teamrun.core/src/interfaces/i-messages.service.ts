/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import type { Chat, ChatWrittenFolders, ContentRange, CutRange, Message, MessageAttachment, MessageContentReadParams, MessageDetailsPageParams, MessageListParams, MessagePage, MessagePageParams, PlansClearedPayload,
  ReplyPage, ReplyPanel, ReplySummary,TeammateLastReply, TeammateUsage, TeammateWork } from "@noldova/teamrun.protocol";

export interface IMessagesService {
  listAsync(params: MessageListParams, transaction?: SqlTransaction): Promise<readonly Message[]>;
  listOutlinesAsync(conversationId: string, afterSequence: number | null, transaction?: SqlTransaction): Promise<readonly Message[]>;
  pageAsync(params: MessagePageParams, transaction?: SqlTransaction): Promise<MessagePage>;
  listEndedAfterAsync(conversationId: string, beforeSequence: number, endedAfter: string, transaction?: SqlTransaction): Promise<readonly Message[]>;
  replyPageAsync(params: MessagePageParams, panel: ReplyPanel, transaction?: SqlTransaction): Promise<ReplyPage>;
  findAsync(messageId: string, transaction?: SqlTransaction): Promise<Message | null>;
  findSummaryAsync(messageId: string, transaction?: SqlTransaction): Promise<ReplySummary | null>;
  readDetailsPageAsync(params: MessageDetailsPageParams, transaction?: SqlTransaction): Promise<Message | null>;
  readContentAsync(params: MessageContentReadParams, transaction?: SqlTransaction): Promise<ContentRange>;
  readCutAsync(params: MessageContentReadParams, transaction?: SqlTransaction): Promise<CutRange>;
  clearFinishedPlansAsync(chat: Chat, transaction?: SqlTransaction): Promise<PlansClearedPayload>;
  findOpenReplyAsync(conversationId: string, transaction?: SqlTransaction): Promise<Message | null>;
  findResumableSessionAsync(conversationId: string, kind: string, providerId: string | null, transaction?: SqlTransaction): Promise<string | null>;
  findWindowTokensAsync(providerId: string, model: string | null, transaction?: SqlTransaction): Promise<number | null>;
  findAttachmentAsync(conversationId: string, path: string, transaction?: SqlTransaction): Promise<MessageAttachment | null>;
  findCheckpointAsync(messageId: string, transaction?: SqlTransaction): Promise<string | null>;
  findEarlierCheckpointRefusalAsync(chatId: string, sequence: number, transaction?: SqlTransaction): Promise<string | null>;
  findCheckpointFolderAsync(messageId: string, transaction?: SqlTransaction): Promise<string | null>;
  listTeammateUsageAsync(): Promise<readonly TeammateUsage[]>;
  listTeammateLastRepliesAsync(): Promise<readonly TeammateLastReply[]>;
  readTeammateWorkAsync(teammateId: string): Promise<TeammateWork>;
  listWrittenFoldersAsync(chatId: string, messageId: string | null): Promise<ChatWrittenFolders>;
  listOpenAsync(transaction?: SqlTransaction): Promise<readonly Message[]>;
  listWithRunningSubAgentsAsync(transaction?: SqlTransaction): Promise<readonly Message[]>;
  nextSequenceAsync(conversationId: string, transaction?: SqlTransaction): Promise<number>;
  insertAsync(message: Message, transaction?: SqlTransaction): Promise<void>;
  updateAsync(message: Message, transaction?: SqlTransaction): Promise<void>;
  setCheckpointAsync(messageId: string, checkpointId: string, transaction?: SqlTransaction): Promise<void>;
  setCheckpointFolderAsync(messageId: string, folderId: string, transaction?: SqlTransaction): Promise<void>;
}
