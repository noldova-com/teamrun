/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import type { BackgroundTask, Chat, ChatMember, ChatMemberSettings, Message, MessageIdParams, MessageSender, MessageSendParams, MessageSendResult, Provenance,
  Provider, ProviderMode, RequestedSettings, Teammate } from "@noldova/teamrun.protocol";

import type { ModeGatePath } from "../enums/mode-gate-path.js";
import type { AnswerLimit } from "../models/answer-limit.js";
import type { GroupPlace } from "../models/group-place.js";
import type { MovedTeammate } from "../models/moved-teammate.js";
import type { NextSettings } from "../models/next-settings.js";
import type { PlacedMessage } from "../models/placed-message.js";
import type { ReplyMode } from "../models/reply-mode.js";
import type { ReplyWork } from "../models/reply-work.js";
import type { SavingSend } from "../models/saving-send.js";
import type { SendAllowance } from "../models/send-allowance.js";
import type { SessionChangedLine } from "../models/session-changed-line.js";
import type { SharedMcpSelection } from "../models/shared-mcp-selection.js";
import type { WakeReach } from "../models/wake-reach.js";
import type { WorkFolder } from "../models/work-folder.js";
import type { ReplyRun } from "../services/engine/reply-run.js";
import type { ISendMark } from "./i-send-mark.js";

export interface IEngineCallbacks {
  requireChatAsync(id: string, transaction?: SqlTransaction): Promise<Chat>;
  goOnAsync(chatId: string, chosenId?: string | null): Promise<Chat>;
  requireAnswererAsync(chatId: string): Promise<Chat>;
  isHeldAsync(chatId: string): Promise<boolean>;
  answeredAsync(reply: Message, transaction?: SqlTransaction): Promise<Message>;
  requireTeammateAsync(id: string | null, transaction?: SqlTransaction): Promise<Teammate>;
  capEndsTasksAsync(teammate: Teammate, chatId: string, limit?: AnswerLimit): Promise<boolean>;
  sendMessageAsync(params: MessageSendParams, prompt: string | null, allowed: SendAllowance | null, signal: AbortSignal | undefined,
    outside?: MessageSender | null, commandLine?: boolean, revoked?: AbortSignal | null, queued?: SavingSend | null,
    place?: GroupPlace | null, mark?: ISendMark | null, checkedReplyId?: string | null): Promise<MessageSendResult>;
  toolModeOfAsync(open: ReplyMode, transaction?: SqlTransaction): Promise<ProviderMode | null>;
  modeIn(requested: RequestedSettings): ProviderMode | null;
  nameOf(reply: Message): string;
  isSessionLeft(source: Message): boolean;
  cancelAsync(params: MessageIdParams): Promise<Message>;
  startedRequestedAsync(reply: Message, transaction?: SqlTransaction): Promise<RequestedSettings>;
  currentRequestedAsync(reply: Message, requested: RequestedSettings, transaction?: SqlTransaction): Promise<RequestedSettings>;
  requireMessageAsync(messageId: string, transaction?: SqlTransaction): Promise<Message>;
  sendWaitingAsync(chatId: string): Promise<void>;
  undoSendsAsync(chatId: string, transaction: SqlTransaction): Promise<void>;
  keepUnsentAnswerAsync(params: MessageSendParams, failure: string, transaction: SqlTransaction): Promise<void>;
  publishWaitingAsync(chatId: string): Promise<void>;
  findGroup(chatId: string): ReplyWork[] | null;
  findOpenReplyAsync(chatId: string): Promise<Message | null>;
  followUrgent(chatId: string): void;
  steerableIn(chatId: string): readonly string[];
  requireWorkFolderAsync(chat: Chat, prepare: boolean, transaction?: SqlTransaction): Promise<WorkFolder>;
  stopForSendAsync(chatId: string, group: readonly ReplyWork[]): Promise<void>;
  isIdleAsync(chatId: string, held?: boolean): Promise<boolean>;
  beginSending(chatId: string): boolean;
  endSending(chatId: string): void;
  track(chatId: string, work: Promise<void>): void;
  settleSafelyAsync(chatId: string, settleAsync: () => Promise<void>): Promise<void>;
  sharedOfAsync(provider: Provider | null, teammateId: string | null, workingDirectory: string, chatId: string, run: ReplyRun, signal: AbortSignal)
    : Promise<SharedMcpSelection>;
  extraFoldersOfAsync(chat: Chat, main: string): Promise<readonly string[]>;
  sendWakesAsync(chatId: string): Promise<void>;
  changeWork(): void;
  requireTurn(token: string): ReplyWork;
  nextSettingsAsync(member: ChatMember): Promise<NextSettings | null>;
  chatModeOfAsync(teammate: Teammate, kind: string, chatId: string, limit: AnswerLimit, transaction?: SqlTransaction): Promise<string | null>;
  unkeptFallbacksAsync(teammate: Teammate, chatId: string, limit: AnswerLimit, transaction?: SqlTransaction): Promise<ReadonlySet<string>>;
  modeCeilingRefusalAsync(reply: Message, requested: RequestedSettings, path: ModeGatePath, ownerIds?: readonly string[]): Promise<string | null>;
  answerLimitAsync(reply: Message, transaction?: SqlTransaction, ownerIds?: readonly string[]): Promise<AnswerLimit>;
  limitRefusalAsync(teammate: Teammate, chatId: string, limit: AnswerLimit, transaction?: SqlTransaction): Promise<string | null>;
  plansFirstAsync(chatId: string, kind: string, teammateId: string | null, transaction?: SqlTransaction): Promise<boolean>;
  offeredOnAsync(provider: Provider, settings: ChatMemberSettings): Promise<ChatMemberSettings | null>;
  windowOnAsync(teammate: Teammate, provider: Provider, model: string | null): Promise<number | null>;
  prepareTeammateReplyAsync(teammate: Teammate, trigger: Message, sequence: number, createdAt: string, hop: number, turns: number, chain: string | null,
    continued: Message | null, transaction?: SqlTransaction): Promise<ReplyWork | null>;
  teammateSettingsOfAsync(teammate: Teammate, kind: string, chatId: string, limit: AnswerLimit): Promise<RequestedSettings>;
  canReply(provider: Provider | null): boolean;
  movedTeammateAsync(current: Teammate, next: Teammate, isModeChosen: boolean, transaction: SqlTransaction): Promise<MovedTeammate>;
  insertLineAsync(chatId: string, line: SessionChangedLine, transaction: SqlTransaction): Promise<PlacedMessage>;
  cancelPendingAsync(item: ReplyWork): Promise<void>;
  findWorkFolderAsync(chat: Chat, prepare: boolean, transaction?: SqlTransaction): Promise<WorkFolder | null>;
  findProviderAsync(id: string | null, transaction?: SqlTransaction): Promise<Provider | null>;
  wakeRequestedAsync(source: Message, requested: RequestedSettings, ownerIds: readonly string[]): Promise<RequestedSettings>;
  wakeReachAsync(source: Message, provenance: Provenance, ownerIds: readonly string[]): Promise<WakeReach>;
  adoptSender(token: string, own: string): boolean;
  holdWake(messageId: string, chatId: string, folder: string): () => void;
  interruptUnstartedAsync(reply: Message): Promise<void>;
  runGroup(key: string, item: ReplyWork, folder: WorkFolder, lease: string): void;
  createRun(item: ReplyWork, folder: WorkFolder | null, requested: RequestedSettings, message?: Message, handed?: RequestedSettings): ReplyRun;
  releaseWake(item: ReplyWork): void;
  endedTaskAsync(chatId: string, taskId: string): Promise<BackgroundTask | null>;
  runningTasksAsync(chatId: string): Promise<readonly BackgroundTask[]>;
  taskOwnersOf(chatId: string, taskIds: readonly string[]): readonly string[];
  restrictionEpochOf(chatId: string): number;
}
