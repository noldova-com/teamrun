/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Change } from "@noldova/context.data";
import type { SqlTransaction } from "@noldova/context.data.sql";
import type { Chat, ChatWrittenFolders, ContentRange, CutRange, Message, MessageAttachment, MessageContentReadParams, MessageDetail, MessageDetailsPageParams, MessageListParams, MessagePage, MessagePageParams, MessageShapeListParams, MessageShapes, PictureSize, PlansClearedPayload,
  Provenance, ReplyPage, ReplyPanel, ReplySummary,TeammateLastReply, TeammateUsage, TeammateWork } from "@noldova/teamrun.protocol";

import type { MovedMessages } from "../models/moved-messages.js";
import type { WaitingPlace } from "../models/waiting-place.js";

export interface IMessagesService {
  whenFreeAsync(): Promise<void>;
  listAsync(params: MessageListParams, transaction?: SqlTransaction): Promise<readonly Message[]>;
  listFirstAsync(params: MessageListParams): Promise<readonly Message[]>;
  listOutlinesAsync(chatId: string, afterSequence: number | null, transaction?: SqlTransaction): Promise<readonly Message[]>;
  listTakenInAsync(chatId: string, replyIds: readonly string[], since: string, transaction?: SqlTransaction): Promise<readonly Message[]>;
  listAskedAsync(replyIds: readonly string[], transaction?: SqlTransaction): Promise<readonly string[]>;
  pageAsync(params: MessagePageParams, transaction?: SqlTransaction, signal?: AbortSignal): Promise<MessagePage>;
  listEndedAfterAsync(chatId: string, beforeSequence: number, endedAfter: string, transaction?: SqlTransaction): Promise<readonly Message[]>;
  listRepliesEndedAfterAsync(chatId: string, teammateId: string | null, beforeSequence: number, endedAfter: string, transaction?: SqlTransaction): Promise<readonly Message[]>;
  replyPageAsync(params: MessagePageParams, panel: ReplyPanel, transaction?: SqlTransaction): Promise<ReplyPage>;
  findAsync(messageId: string, transaction?: SqlTransaction): Promise<Message | null>;
  findSummaryAsync(messageId: string, transaction?: SqlTransaction): Promise<ReplySummary | null>;
  readDetailsPageAsync(params: MessageDetailsPageParams, transaction?: SqlTransaction): Promise<Message | null>;
  readContentAsync(params: MessageContentReadParams, transaction?: SqlTransaction): Promise<ContentRange>;
  readCutAsync(params: MessageContentReadParams, transaction?: SqlTransaction): Promise<CutRange>;
  clearFinishedPlansAsync(chat: Chat, transaction?: SqlTransaction): Promise<PlansClearedPayload>;
  findOpenReplyAsync(chatId: string, transaction?: SqlTransaction): Promise<Message | null>;
  findLastUseAsync(chatId: string): Promise<string | null>;
  findLastReplyAsync(chatId: string, teammateId: string | null, beforeSequence: number, transaction?: SqlTransaction): Promise<Message | null>;
  findResumableSessionAsync(chatId: string, kind: string, providerId: string | null, transaction?: SqlTransaction): Promise<string | null>;
  findLastMentionedAsync(chatId: string): Promise<string | null>;
  findWindowTokensAsync(providerId: string, model: string | null): Promise<number | null>;
  findOwnWindowTokensAsync(providerId: string, model: string | null): Promise<number | null>;
  findAttachmentAsync(chatId: string, path: string, transaction?: SqlTransaction): Promise<MessageAttachment | null>;
  findCheckpointAsync(messageId: string, transaction?: SqlTransaction): Promise<string | null>;
  findEarlierCheckpointRefusalAsync(chatId: string, sequence: number, transaction?: SqlTransaction): Promise<string | null>;
  findCheckpointFolderAsync(messageId: string, transaction?: SqlTransaction): Promise<string | null>;
  listTeammateUsageAsync(): Promise<readonly TeammateUsage[]>;
  findLastProvenanceAsync(chatId: string, teammateId: string | null, transaction?: SqlTransaction): Promise<Provenance | null>;
  findLastDefaultProvenanceAsync(chatId: string, transaction?: SqlTransaction): Promise<Provenance | null>;
  listTeammateLastRepliesAsync(): Promise<readonly TeammateLastReply[]>;
  readTeammateWorkAsync(teammateId: string): Promise<TeammateWork>;
  listWrittenFoldersAsync(chatId: string, messageId: string | null, isShown?: boolean): Promise<ChatWrittenFolders>;
  listShapesAsync(params: MessageShapeListParams): Promise<MessageShapes>;
  listOpenAsync(transaction?: SqlTransaction): Promise<readonly Message[]>;
  endUnreadAsync(keptIds: readonly string[], transaction: SqlTransaction): Promise<void>;
  listWithRunningSubAgentsAsync(transaction?: SqlTransaction): Promise<readonly Message[]>;
  listChangesAsync(sequence: number, limit: number, transaction?: SqlTransaction): Promise<readonly Change[]>;
  isPlanWaitingAsync(reply: Message, transaction: SqlTransaction): Promise<boolean>;
  nextSequenceAsync(chatId: string, transaction?: SqlTransaction): Promise<number>;
  hasStartedAsync(chatId: string, transaction?: SqlTransaction): Promise<boolean>;
  findWaitingPlaceAsync(chatId: string, startedIds: readonly string[], startingId: string | null, transaction: SqlTransaction,
    asideIds?: readonly string[]): Promise<WaitingPlace>;
  makeRoomAsync(place: WaitingPlace, count: number, transaction: SqlTransaction): Promise<MovedMessages>;
  insertAsync(message: Message, transaction?: SqlTransaction, originId?: string | null): Promise<void>;
  updateAsync(message: Message, transaction?: SqlTransaction): Promise<void>;
  updateStreamedAsync(message: Message): Promise<void>;
  isSavedAsync(message: Message): Promise<boolean>;
  updateFoundAsync(message: Message, transaction?: SqlTransaction): Promise<boolean>;
  updateHeldAsync(message: Message, held: Message, isStreamed: boolean): Promise<boolean>;
  updateEndedAsync(message: Message, transaction?: SqlTransaction): Promise<boolean>;
  appendEndedAsync(message: Message, detail: MessageDetail): Promise<Message | null>;
  addPictureSizesAsync(messageId: string, sizes: readonly PictureSize[], transaction?: SqlTransaction): Promise<boolean>;
  setCheckpointAsync(messageId: string, checkpointId: string, transaction?: SqlTransaction): Promise<void>;
  setCheckpointFolderAsync(messageId: string, folderId: string, transaction?: SqlTransaction): Promise<void>;
}
