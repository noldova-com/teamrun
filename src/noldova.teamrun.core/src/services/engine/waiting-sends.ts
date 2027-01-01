/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { ArgumentException } from "@noldova/context.exceptions";
import { ServiceException } from "@noldova/teamrun.services";
import { AttachmentInput, type ChatIdParams, type Chat, DetailKind, ErrorCode, Event, EventName, LeftMessage, Message, type MessageAttachment, MessageAuthor,
  MessageDelivery, MessageDetail, MessageSendParams, MessageStatus, type PersonFlag, Resources as ProtocolResources, SentWaitingMessage, TeammateMention,
  WaitingMessage, type WaitingMessageAddParams, type WaitingMessageEditParams, type WaitingMessageIdParams, WaitingMessagesPayload, WaitingNotice,
  WaitingMessagesTaken, WaitingNoticeKind, type SteerHold } from "@noldova/teamrun.protocol";

import { ReplyInProgressException } from "../../exceptions/reply-in-progress.exception.js";
import { SaveUnfinishedException } from "../../exceptions/save-unfinished.exception.js";
import { SendTakenBackException } from "../../exceptions/send-taken-back.exception.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { ChatWakeKind } from "../../enums/chat-wake-kind.js";
import { ChatWakeState } from "../../enums/chat-wake-state.js";
import { OwedRemovalKind } from "../../enums/owed-removal-kind.js";
import { SteerOutcome } from "../../enums/steer-outcome.js";
import { Guid } from "../../models/guid.js";
import type { GroupPlace } from "../../models/group-place.js";
import { HandedSteer } from "../../models/handed-steer.js";
import { KeptWaitingFiles } from "../../models/kept-waiting-files.js";
import type { ReplyWork } from "../../models/reply-work.js";
import { SavingSend } from "../../models/saving-send.js";
import { SteeredMessage } from "../../models/steered-message.js";
import { TurnSteer } from "../../models/turn-steer.js";
import { WaitingEdit } from "../../models/waiting-edit.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { DiskRefusal } from "../disk-refusal.js";
import { AttachmentNames } from "../removals/attachment-names.js";
import { AttachmentRemovals } from "../removals/attachment-removals.js";
import { UnflushedTransaction } from "../unflushed-transaction.js";
import { AddedMessageSave } from "./added-message-save.js";
import { AttachmentStore } from "./attachment-store.js";
import type { ChatWakes } from "./chat-wakes.js";
import type { EngineServices } from "./engine-services.js";
import { MentionCheck } from "./mention-check.js";
import type { OpenAsk } from "./open-ask.js";
import { QueuedSend } from "./queued-send.js";
import { ReplyOrder } from "./reply-order.js";
import type { ReplyPlaces } from "./reply-places.js";
import type { ReplyRun } from "./reply-run.js";
import type { SavingSends } from "./saving-sends.js";
import type { TurnState } from "./turn-state.js";
import { WaitingMessages } from "./waiting-messages.js";

export class WaitingSends {
  private readonly context: DatabaseContext;
  private readonly chats: IChatsService;
  private readonly teammates: ITeammatesService;
  private readonly events: IEventSink;
  private readonly places: ReplyPlaces;
  private readonly log: ILog | null;
  private readonly attachments: AttachmentStore;
  private readonly removals: AttachmentRemovals;
  private readonly state: TurnState;
  private readonly waiting: WaitingMessages;
  private readonly steering: Map<string, Promise<void>> = new Map();
  private readonly adding: Set<string> = new Set();
  private readonly going: Map<string, WaitingMessage> = new Map();
  private readonly sent: Map<string, readonly SentWaitingMessage[]> = new Map();
  private readonly unsettled: Map<string, HandedSteer> = new Map();
  private uncertainCopies: readonly HandedSteer[] = [];
  private readonly untaken: Map<string, ReplyWork[]> = new Map();
  private readonly unsaved: Map<string, WaitingMessage> = new Map();
  private readonly unjoined: WeakMap<ReplyWork[], WaitingMessage> = new WeakMap();
  private readonly refused: Set<string> = new Set();
  private isRetrying: boolean = false;
  private lastWaitingTime: number = 0;
  private readonly requireChatAsync: IEngineCallbacks["requireChatAsync"];
  private readonly sendMessageAsync: IEngineCallbacks["sendMessageAsync"];
  private readonly isHeldAsync: IEngineCallbacks["isHeldAsync"];
  private readonly wakes: ChatWakes;
  private readonly savingSends: SavingSends;
  private readonly timer: ITimer;
  private readonly slow: Set<string> = new Set();
  private readonly findGroup: IEngineCallbacks["findGroup"];
  private readonly followUrgent: IEngineCallbacks["followUrgent"];
  private readonly steerableIn: IEngineCallbacks["steerableIn"];
  private readonly stopForSendAsync: IEngineCallbacks["stopForSendAsync"];
  private readonly isIdleAsync: IEngineCallbacks["isIdleAsync"];
  private readonly beginSending: IEngineCallbacks["beginSending"];
  private readonly endSending: IEngineCallbacks["endSending"];
  private readonly track: IEngineCallbacks["track"];
  private readonly settleSafelyAsync: IEngineCallbacks["settleSafelyAsync"];

  public constructor(services: EngineServices, state: TurnState, callbacks: IEngineCallbacks, wakes: ChatWakes,
    savingSends: SavingSends, timer: ITimer) {
    this.context = services.context;
    this.chats = services.chats;
    this.teammates = services.teammates;
    this.events = services.events;
    this.log = services.log;
    this.attachments = services.attachments;
    this.removals = new AttachmentRemovals(services.context, services.attachments, services.log);
    this.places = services.places;
    this.state = state;
    this.waiting = new WaitingMessages(services.context, services.log);
    this.wakes = wakes;
    this.savingSends = savingSends;
    this.timer = timer;
    this.requireChatAsync = callbacks.requireChatAsync;
    this.sendMessageAsync = callbacks.sendMessageAsync;
    this.isHeldAsync = callbacks.isHeldAsync;
    this.findGroup = callbacks.findGroup;
    this.followUrgent = callbacks.followUrgent;
    this.steerableIn = callbacks.steerableIn;
    this.stopForSendAsync = callbacks.stopForSendAsync;
    this.isIdleAsync = callbacks.isIdleAsync;
    this.beginSending = callbacks.beginSending;
    this.endSending = callbacks.endSending;
    this.track = callbacks.track;
    this.settleSafelyAsync = callbacks.settleSafelyAsync;
  }

  public addWaitingAsync(params: WaitingMessageAddParams, fromOutside: boolean, signal: AbortSignal | undefined,
    askedIn: number | null): Promise<WaitingMessage> {
    const send = new SavingSend(params.message.chatId, null, true, null, null, null, params.message.sendId);
    return this.savingSends.followAsync(send, signal, () => this.storeWaitingAsync(params, fromOutside, askedIn, send));
  }

  private async storeWaitingAsync(params: WaitingMessageAddParams, fromOutside: boolean, askedIn: number | null, send: SavingSend): Promise<WaitingMessage> {
    const chat = await this.requireChatAsync(params.message.chatId);
    const fit = await this.fitWaitingAsync(params.message, chat);
    this.lastWaitingTime = Math.max(Date.now(), this.lastWaitingTime + 1);
    const checked = new WaitingMessage(Guid.createVersion7().toString(), params.delivery, fit, new Date(this.lastWaitingTime).toISOString(), null, fromOutside);
    const added = checked.withMessage(this.keepWaitingFiles(checked.id, fit).message);
    if (!fromOutside && askedIn === this.state.agentStops.current)
      this.state.agentStops.ask(added.id);
    await this.savingSends.saveAsync(send, new AddedMessageSave(added, this.waiting, this.adding, this.attachments,
      () => this.removeWaitingFilesAsync(added)));
    this.adding.delete(added.id);
    this.untaken.delete(chat.id);
    await this.showWaitingAsync(chat.id);
    if (!send.isReleased)
      return added.withFailure(Resources.waitingMessageNotSent);
    await this.deliverStoredAsync(added, fromOutside);
    return added;
  }

  public async listWaitingAsync(params: ChatIdParams): Promise<WaitingMessagesPayload> {
    const chat = await this.requireChatAsync(params.chatId);
    return this.shownOfAsync(chat.id);
  }

  public async editWaitingAsync(params: WaitingMessageEditParams, fromOutside: boolean): Promise<WaitingMessage> {
    await this.settleAgainAsync(t => t.waiting.id === params.id);
    const isStopped = await this.savingSends.returnQueuedAsync(params.id);
    let asks: readonly OpenAsk[] = [];
    const { current, edited, dropped } = await this.context.database.connection.runInTransactionAsync(async (transaction): Promise<WaitingEdit> => {
      const found = await this.requireWaitingAsync(params.id, transaction);
      if (params.message.chatId !== found.chatId)
        throw new ServiceException(ErrorCode.InvalidParams, Resources.formatWaitingMessageOtherChat(found.id),
          [found.id, params.message.chatId]);
      const fit = await this.fitWaitingAsync(params.message, await this.requireChatAsync(found.chatId, transaction), transaction, found.message);
      const kept = this.keepWaitingFiles(found.id, fit);
      const free = found.withMessage(kept.message, found.fromOutside || fromOutside);
      const changed = isStopped ? free.withFailure(Resources.messageTakenBack) : free;
      await this.waiting.updateAsync(changed, transaction);
      if (fromOutside)
        asks = this.state.agentStops.beginEdit(found.id);
      const held = AttachmentNames.waiting(found.chatId, found.id, kept.files.map(t => t.path));
      const dropped = AttachmentNames.waiting(found.chatId, found.id, found.message.attachments.map(t => t.path).filter(t => !Object.isNull(t)))
        .filter(t => !held.includes(t));
      await this.context.owedRemovals.settleAsync(OwedRemovalKind.Attachment, held, transaction);
      await this.context.owedRemovals.addAsync(OwedRemovalKind.Attachment, dropped, transaction);
      return new WaitingEdit(found, changed, dropped);
    }).catch((error: unknown) => {
      this.state.agentStops.endEdit(asks, false);
      if (asks.some(t => !t.isOver))
        this.track(params.message.chatId, this.deliverAgainAsync(params.message.chatId, params.id));
      throw error;
    });
    this.state.agentStops.endEdit(asks, true);
    await this.removeWaitingFilesAsync(current, dropped);
    this.untaken.delete(edited.chatId);
    await this.showWaitingAsync(edited.chatId);
    await this.sendChangedAsync(edited.chatId);
    return edited;
  }

  public async removeWaitingAsync(params: WaitingMessageIdParams): Promise<void> {
    await this.settleAgainAsync(t => t.waiting.id === params.id);
    await this.savingSends.returnQueuedAsync(params.id);
    const current = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const found = await this.requireWaitingAsync(params.id, transaction);
      await this.waiting.removeAsync(found, transaction);
      return found;
    });
    await this.removeWaitingFilesAsync(current);
    this.untaken.delete(current.chatId);
    this.refused.delete(current.id);
    await this.showWaitingAsync(current.chatId);
    this.track(current.chatId, this.sendChangedAsync(current.chatId));
  }

  public async sendWaitingNowAsync(params: WaitingMessageIdParams, fromOutside: boolean): Promise<WaitingMessage> {
    const ask = this.state.agentStops.openAsk(params.id, fromOutside);
    try {
      return await this.sendAskedAsync(params, fromOutside, ask);
    }
    finally {
      this.state.agentStops.closeAsk(ask);
    }
  }

  private async sendAskedAsync(params: WaitingMessageIdParams, fromOutside: boolean, ask: OpenAsk): Promise<WaitingMessage> {
    await this.settleAgainAsync(t => t.waiting.id === params.id);
    const isStopped = await this.savingSends.returnQueuedAsync(params.id);
    const now = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const current = await this.requireWaitingAsync(params.id, transaction);
      if (isStopped)
        return current;
      const changed = current.withMessage(current.message).withDelivery(MessageDelivery.StopAndSend);
      await this.waiting.updateAsync(changed, transaction);
      return changed;
    });
    if (!isStopped)
      this.state.agentStops.grant(ask);
    this.untaken.delete(now.chatId);
    await this.showWaitingAsync(now.chatId);
    if (!isStopped)
      await this.deliverStoredAsync(now, fromOutside);
    return now;
  }

  public async goesFirstAsync(reply: Message, waits: boolean): Promise<boolean> {
    const { chatId, teammateId } = reply;
    let goesFirst: boolean;
    do {
      if (waits)
        await this.steering.get(chatId);
      const chat = await this.requireChatAsync(chatId);
      const waiting = (await this.waiting.listAsync(chatId)).filter(t => Object.isNull(t.failure) && this.state.agentStops.lets(t.id));
      const answered = await this.context.personFlags.answeredAsync(chatId, waiting.flatMap(t => t.message.answeredFlagIds));
      goesFirst = this.steering.has(chatId) || waiting.some(t => ReplyOrder.addresses(t, teammateId, chat, answered)
        || t.delivery === MessageDelivery.Steer && WaitingSends.steersInto(t.message, reply, answered));
    } while (waits && this.steering.has(chatId));
    return goesFirst;
  }

  public isSteering(chatId: string): boolean {
    return this.steering.has(chatId);
  }

  public async queuedForAsync(reply: Message, transaction?: SqlTransaction): Promise<readonly WaitingMessage[]> {
    const chat = await this.requireChatAsync(reply.chatId, transaction);
    const waiting = (await this.listReadyAsync(reply.chatId, transaction)).filter(t => this.state.agentStops.lets(t.id));
    const answered = await this.context.personFlags.answeredAsync(chat.id, waiting.flatMap(t => t.message.answeredFlagIds), transaction);
    return waiting.filter(t => ReplyOrder.addresses(t, reply.teammateId, chat, answered));
  }

  public async takeQueuedAsync(reply: Message): Promise<WaitingMessagesTaken> {
    const { chatId } = reply;
    const taken = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const waiting = await this.queuedForAsync(reply, transaction);
      const chat = await this.requireChatAsync(chatId, transaction);
      const answered = await this.context.personFlags.answeredAsync(chatId, waiting.flatMap(t => t.message.answeredFlagIds), transaction);
      const going = waiting.filter(t => WaitingSends.goesInto(t, reply, chat, answered));
      for (const message of going)
        await this.waiting.updateAsync(message.withDelivery(MessageDelivery.Steer), transaction);
      return new WaitingMessagesTaken(going.length, 0, waiting.filter(t => !going.includes(t)).map(() => new LeftMessage(null, Resources.messageNotSteerable)));
    });
    if (taken.fromPerson > 0) {
      this.untaken.delete(chatId);
      await this.showWaitingAsync(chatId);
      this.track(chatId, this.sendWaitingAsync(chatId));
    }
    return taken;
  }

  public chatIdsAsync(): Promise<readonly string[]> {
    return this.waiting.chatIdsAsync();
  }

  public async keepUnsentAnswerAsync(params: MessageSendParams, failure: string, transaction: SqlTransaction): Promise<void> {
    const id = Guid.createVersion7().toString();
    await this.waiting.addAsync(new WaitingMessage(id, MessageDelivery.Queue, params, new Date().toISOString(), failure), transaction);
  }

  public async holdAllAsync(failure: string, transaction: SqlTransaction): Promise<readonly string[]> {
    const chatIds = await this.waiting.chatIdsAsync(transaction);
    for (const chatId of chatIds)
      for (const message of (await this.waiting.listAsync(chatId, transaction)).filter(t => Object.isNull(t.failure)))
        await this.waiting.updateAsync(message.withFailure(failure), transaction);
    return chatIds;
  }

  public async resumeAsync(): Promise<void> {
    for (const chatId of await this.waiting.chatIdsAsync())
      await this.sendWaitingAsync(chatId);
  }

  public async sendWaitingAsync(chatId: string, isChanged: boolean = false): Promise<void> {
    if (this.state.closing || this.steering.has(chatId) || !this.beginSending(chatId))
      return;
    let idle = false;
    let taken: WaitingMessage | null = null;
    try {
      await this.settleAgainAsync(t => t.chatId === chatId);
      idle = await this.isIdleAsync(chatId, true) && !await this.isHeldAsync(chatId);
      if (idle)
        this.discardUncertainCopies(chatId);
      if (idle && !this.state.closing && !this.steering.has(chatId)) {
        taken = await this.takeAsync(transaction => this.findNextAsync(chatId, isChanged, transaction));
        if (isChanged)
          this.unsaved.delete(chatId);
      }
    }
    catch (error) {
      this.endSending(chatId);
      throw error;
    }
    if (idle)
      this.untaken.delete(chatId);
    if (Object.isNull(taken)) {
      this.endSending(chatId);
      if (!idle) {
        this.state.lookAgain(this.findGroup(chatId));
        await this.steerWaitingAsync(chatId);
      }
      return;
    }
    const next = taken;
    this.track(chatId, this.sendNextAsync(next).finally(() => this.endSending(chatId)).then(async () => {
      await this.removeWaitingFilesAsync(next);
      await this.sendWaitingAsync(chatId);
    }, async (error: unknown) => {
      await this.keepUnsentAsync(next, error);
    }));
  }

  public async joinNextAsync(chat: Chat, place: GroupPlace, busy: ReadonlySet<string | null>): Promise<boolean> {
    if (busy.size === 0)
      await this.steering.get(chat.id);
    await this.settleAgainAsync(t => t.chatId === chat.id);
    const next = await this.takeAsync(async transaction => {
      UnflushedTransaction.mark(transaction);
      const waiting = await this.listReadyAsync(chat.id, transaction);
      const answered = await this.context.personFlags.answeredAsync(chat.id, waiting.flatMap(t => t.message.answeredFlagIds), transaction);
      return ReplyOrder.nextMessage(waiting.filter(t => this.state.agentStops.lets(t.id)), chat, busy, answered);
    });
    this.unjoined.delete(place.work);
    if (Object.isNull(next))
      return false;
    try {
      await this.sendNextAsync(next, place);
      await this.removeWaitingFilesAsync(next);
    }
    catch (error) {
      return await this.keepUnsentAsync(next, error, place);
    }
    return true;
  }

  public joinAgainLater(place: GroupPlace, error: unknown): void {
    const next = this.unjoined.get(place.work);
    if (!Object.isUndefined(next) && DiskRefusal.isRefusal(error))
      this.waitForSave(next);
  }

  private async sendChangedAsync(chatId: string): Promise<void> {
    try {
      await this.sendWaitingAsync(chatId, true);
    }
    finally {
      this.followUrgent(chatId);
    }
  }

  private async sendNextAsync(next: WaitingMessage, place: GroupPlace | null = null): Promise<void> {
    const send = new SavingSend(next.chatId, this.queuedSendOf(next, t => this.returnSentAsync(next, t)));
    const ended = new AbortController();
    void this.tellSlowAsync(next.chatId, ended.signal);
    try {
      await this.savingSends.followAsync(send, undefined, async () => {
        await this.sendMessageAsync(next.message, null, null, undefined, null, next.fromOutside, null, send, place);
      });
      this.refused.delete(next.id);
    }
    finally {
      ended.abort();
      if (this.slow.delete(next.chatId))
        await this.showWaitingAsync(next.chatId);
    }
  }

  private async tellSlowAsync(chatId: string, ended: AbortSignal): Promise<void> {
    await this.timer.delayAsync(Resources.slowSendDelay, ended).catch(() => undefined);
    if (ended.aborted)
      return;
    this.slow.add(chatId);
    await this.showWaitingAsync(chatId);
  }

  private queuedSendOf(waiting: WaitingMessage, returnAsync: (transaction: SqlTransaction) => Promise<void>): QueuedSend {
    return new QueuedSend(waiting.id, returnAsync, t => this.endGoing(waiting, t));
  }

  private endGoing(waiting: WaitingMessage, replyIds: readonly string[]): void {
    this.going.delete(waiting.id);
    if (replyIds.length > 0)
      this.sent.set(waiting.chatId, [...this.sentIn(waiting.chatId), new SentWaitingMessage(waiting.id, replyIds)]);
    this.track(waiting.chatId, this.showEndAsync(waiting.chatId));
  }

  private async showEndAsync(chatId: string): Promise<void> {
    if (!await this.showWaitingAsync(chatId))
      await this.showWaitingAsync(chatId);
  }

  private async returnSentAsync(waiting: WaitingMessage, transaction: SqlTransaction): Promise<void> {
    if (await this.returnKeptAsync(waiting, transaction) || Object.isNull(await this.chats.findAsync(waiting.chatId, transaction)))
      return;
    await this.waiting.addAsync(waiting.withFailure(Resources.messageTakenBack), transaction);
    await this.context.owedRemovals.settleAsync(OwedRemovalKind.Attachment, [AttachmentNames.waitingFolder(waiting.chatId, waiting.id)], transaction);
  }

  private async returnKeptAsync(waiting: WaitingMessage, transaction: SqlTransaction): Promise<boolean> {
    const found = await this.waiting.findAsync(waiting.id, transaction);
    if (Object.isNull(found))
      return false;
    await this.waiting.updateAsync(found.withFailure(Resources.messageTakenBack), transaction);
    return true;
  }

  private async keepUnsentAsync(next: WaitingMessage, error: unknown, place: GroupPlace | null = null): Promise<boolean> {
    const chatId = next.chatId;
    const sendsNext = Object.isNull(place);
    if (error instanceof SendTakenBackException) {
      await this.showWaitingAsync(chatId);
      if (sendsNext)
        await this.sendWaitingAsync(chatId);
      return true;
    }
    if (error instanceof ReplyInProgressException) {
      this.going.delete(next.id);
      await this.showWaitingAsync(chatId);
      await this.sendWaitingAsync(chatId);
      return false;
    }
    let kept = false;
    const isRefused = DiskRefusal.isRefusal(error);
    const isAgain = this.refused.delete(next.id) && isRefused;
    if (isRefused)
      this.refused.add(next.id);
    try {
      if (!isAgain)
        this.log?.write(Resources.formatWaitingMessageNotSent(chatId, Resources.formatFailureKind(error)));
    }
    finally {
      if (!(error instanceof SaveUnfinishedException))
        await this.settleSafelyAsync(chatId, async () => {
          try {
            kept = await this.keepFailureAsync(next, isRefused ? null : error instanceof ServiceException ? error.message : Resources.waitingMessageNotSent);
          }
          finally {
            if (!kept) {
              this.waitForSave(next);
              if (!Object.isNull(place))
                this.unjoined.set(place.work, next);
            }
            this.going.delete(next.id);
            await this.showWaitingAsync(chatId);
          }
          if (sendsNext)
            await this.sendWaitingAsync(chatId);
        });
    }
    return kept;
  }

  private waitForSave(next: WaitingMessage): void {
    this.unsaved.set(next.chatId, next);
    if (this.isRetrying)
      return;
    this.isRetrying = true;
    void this.savingSends.retryAsync(() => this.saveUnsavedAsync()).then(isSaved => {
      this.isRetrying = false;
      const waiting = isSaved ? [...this.unsaved.values()] : [];
      this.unsaved.clear();
      for (const item of waiting)
        this.track(item.chatId, this.sendSavedAsync(item));
    });
  }

  private async sendSavedAsync(waiting: WaitingMessage): Promise<void> {
    try {
      await this.sendWaitingAsync(waiting.chatId);
    }
    catch (error) {
      this.waitForSave(waiting);
      throw error;
    }
  }

  private async saveUnsavedAsync(): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      for (const { id } of [...this.unsaved.values()]) {
        const found = await this.waiting.findAsync(id, transaction);
        if (!Object.isNull(found))
          await this.waiting.updateAsync(found, transaction);
      }
    });
  }

  private async keepFailureAsync(next: WaitingMessage, failure: string | null): Promise<boolean> {
    const waits = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const found = await this.waiting.findAsync(next.id, transaction);
      if (!Object.isNull(found) && !Object.isNull(failure))
        await this.waiting.updateAsync(found.withFailure(failure), transaction);
      return !Object.isNull(found);
    });
    if (!waits)
      await this.removeWaitingFilesAsync(next);
    return !waits || !Object.isNull(failure);
  }

  private async findNextAsync(chatId: string, isChanged: boolean, transaction: SqlTransaction): Promise<WaitingMessage | null> {
    UnflushedTransaction.mark(transaction);
    return this.unsaved.has(chatId) && !isChanged ? null
      : (await this.listReadyAsync(chatId, transaction)).find(t => Object.isNull(t.failure) && this.state.agentStops.lets(t.id)) ?? null;
  }

  private async takeAsync(findAsync: (transaction: SqlTransaction) => Promise<WaitingMessage | null>): Promise<WaitingMessage | null> {
    const taken: WaitingMessage[] = [];
    try {
      return await this.context.database.connection.runInTransactionAsync(async transaction => {
        const found = await findAsync(transaction);
        if (!Object.isNull(found)) {
          this.going.set(found.id, found);
          taken.push(found);
        }
        return found;
      });
    }
    catch (error) {
      for (const item of taken) {
        this.going.delete(item.id);
        this.track(item.chatId, this.showEndAsync(item.chatId));
      }
      throw error;
    }
  }

  private async listReadyAsync(chatId: string, transaction?: SqlTransaction): Promise<readonly WaitingMessage[]> {
    return (await this.waiting.listAsync(chatId, transaction))
      .filter(t => !this.adding.has(t.id) && !this.going.has(t.id) && !this.savingSends.isReturning(t.id));
  }

  private async listShownAsync(chatId: string): Promise<readonly WaitingMessage[]> {
    const stored = (await this.waiting.listAsync(chatId)).filter(t => !this.adding.has(t.id) && !this.going.has(t.id));
    return WaitingMessages.merge(stored, [...this.going.values()].filter(t => t.chatId === chatId))
      .map(t => this.savingSends.isReturning(t.id) ? t.withFailure(Resources.messageTakenBack) : this.isPastReturn(t.id) ? t.withGoing() : t);
  }

  private isPastReturn(id: string): boolean {
    return this.going.has(id) && !this.savingSends.canReturn(id);
  }

  private discardUncertainCopies(chatId: string): void {
    const discarded = this.uncertainCopies.filter(t => t.chatId === chatId);
    this.uncertainCopies = this.uncertainCopies.filter(t => t.chatId !== chatId);
    for (const steer of discarded)
      this.discardCopies(steer);
  }

  private async removeWaitingFilesAsync(message: WaitingMessage,
    names: readonly string[] = [AttachmentNames.waitingFolder(message.chatId, message.id)]): Promise<void> {
    await this.removals.finishAsync(names, t => Resources.formatWaitingFilesNotRemoved(message.id, Resources.formatFailureKind(t)));
  }

  private discardCopies(steer: HandedSteer): void {
    try {
      this.attachments.discard(steer.attachments);
    }
    catch (error) {
      this.log?.write(Resources.formatWaitingFilesNotRemoved(steer.waiting.id, Resources.formatFailureKind(error)));
    }
  }

  private keepWaitingFiles(id: string, message: MessageSendParams): KeptWaitingFiles {
    const kept = this.attachments.saveWaiting(message.chatId, id, message.attachments);
    return new KeptWaitingFiles(new MessageSendParams(message.chatId, message.text, message.requested, message.providerId, kept.map(t => new AttachmentInput(t.name, t.mediaType, null, t.path)),
      message.mentionedTeammateIds, message.responderTeammateId, message.senderToken, message.wakeWhenDone, message.answeredFlagIds,
      message.urgent, message.answersQuestion), kept);
  }

  private async fitWaitingAsync(message: MessageSendParams, chat: Chat, transaction?: SqlTransaction,
    edited: MessageSendParams = message): Promise<MessageSendParams> {
    if (!Object.isNull(message.senderToken))
      throw new ArgumentException(ProtocolResources.waitingFromPersonOnly, ProtocolResources.messageField);
    if (!Object.isNull(chat.organizationChat))
      return new MessageSendParams(message.chatId, message.text, message.requested, message.providerId, message.attachments, [],
        chat.organizationChat.teammateId, message.senderToken, message.wakeWhenDone, message.answeredFlagIds, false, edited.answersQuestion);
    if (edited.answersQuestion)
      return new MessageSendParams(message.chatId, message.text, message.requested, message.providerId, message.attachments, [], edited.responderTeammateId,
        null, false, message.answeredFlagIds, false, true);
    const available = (await this.teammates.listAsync(transaction)).map(t => new TeammateMention(t.id, t.name));
    if (!MentionCheck.matches(message.text, message.mentionedTeammateIds, available, false))
      throw new ServiceException(ErrorCode.Conflict, Resources.waitingMentionsMismatch, []);
    return message;
  }

  private async requireWaitingAsync(id: string, transaction: SqlTransaction): Promise<WaitingMessage> {
    const found = await this.waiting.findAsync(id, transaction);
    if (this.going.has(id))
      throw new ServiceException(ErrorCode.Conflict, Resources.waitingMessageGoing, [id, ProtocolResources.messageSentRefusal]);
    if (Object.isNull(found) || this.adding.has(id))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatWaitingMessageNotFound(id), [id]);
    if (this.unsettled.has(id))
      throw new ServiceException(ErrorCode.Conflict, Resources.steerNotStored, [id]);
    return found;
  }

  public showWaitingAsync(chatId: string): Promise<boolean> {
    return this.publishWaitingAsync(chatId).then(() => true, (error: unknown) => {
      this.log?.write(Resources.formatWaitingMessagesNotShown(chatId, Resources.formatFailureKind(error)));
      return false;
    });
  }

  public async publishWaitingAsync(chatId: string): Promise<void> {
    this.events.publish(new Event(EventName.WaitingMessagesChanged, (await this.shownOfAsync(chatId)).toJson()));
  }

  private async shownOfAsync(chatId: string): Promise<WaitingMessagesPayload> {
    const shown = await this.listShownAsync(chatId);
    const answered = await this.context.personFlags.answeredAsync(chatId,
      shown.filter(t => t.delivery === MessageDelivery.Steer).flatMap(t => t.message.answeredFlagIds));
    return new WaitingMessagesPayload(chatId, shown.map(t => t.withHold(this.holdOf(t, answered))), false, await this.listNoticesAsync(chatId),
      this.slow.has(chatId), this.steerableIn(chatId), this.sentIn(chatId));
  }

  private sentIn(chatId: string): readonly SentWaitingMessage[] {
    const group = this.findGroup(chatId) ?? [];
    const sent = (this.sent.get(chatId) ?? []).filter(t => group.some(u => t.replyIds.includes(u.message.id)));
    if (sent.length === 0)
      this.sent.delete(chatId);
    return sent;
  }

  private async listNoticesAsync(chatId: string): Promise<readonly WaitingNotice[]> {
    if (!this.state.agentStops.isStoppedByPerson)
      return [];
    const ready = (await this.wakes.listAsync(ChatWakeState.Ready)).filter(t => t.chatId === chatId && t.kind !== ChatWakeKind.Reminder);
    return Promise.all(ready.map(async t => {
      if (t.kind === ChatWakeKind.Reply)
        return new WaitingNotice(t.id, WaitingNoticeKind.Chat, (await this.chats.findAsync(t.watchedChatId))?.title ?? null);
      const name = t.view?.[ProtocolResources.nameField];
      return new WaitingNotice(t.id, WaitingSends.noticeKindOf(t.kind),
        Object.isString(name) ? name : null);
    }));
  }

  private static noticeKindOf(kind: ChatWakeKind): WaitingNoticeKind {
    if (kind === ChatWakeKind.Unreached)
      return WaitingNoticeKind.Unreached;
    return kind === ChatWakeKind.Command ? WaitingNoticeKind.Command : WaitingNoticeKind.SubAgent;
  }

  private async deliverStoredAsync(message: WaitingMessage, fromOutside: boolean): Promise<void> {
    try {
      await this.deliverWaitingAsync(message, fromOutside);
    }
    catch (error) {
      this.log?.write(Resources.formatWaitingMessageNotDelivered(message.chatId, Resources.formatFailureKind(error)));
    }
  }

  private async deliverAgainAsync(chatId: string, id: string): Promise<void> {
    for (const message of (await this.listReadyAsync(chatId)).filter(t => t.id === id))
      await this.deliverStoredAsync(message, false);
  }

  private async deliverWaitingAsync(message: WaitingMessage, fromOutside: boolean): Promise<void> {
    const group = this.findGroup(message.chatId);
    if (message.delivery === MessageDelivery.StopAndSend && !Object.isNull(group) && this.state.agentStops.interrupts(message.id, fromOutside)) {
      this.state.letPass(group);
      await this.stopForSendAsync(message.chatId, group);
    }
    else
      await this.sendWaitingAsync(message.chatId, true);
  }

  private holdOf(waiting: WaitingMessage, answered: readonly PersonFlag[]): SteerHold | null {
    const group = this.findGroup(waiting.chatId);
    if (waiting.delivery !== MessageDelivery.Steer || waiting.fromOutside || Object.isNull(group))
      return null;
    for (const [item, run] of this.state.replyRuns)
      if (group.includes(item) && !Object.isNull(run.steerHold) && WaitingSends.steersInto(waiting.message, item.message, answered))
        return run.steerHold;
    return null;
  }

  public async followSteeringAsync(chatId: string, isHoldChanged: boolean): Promise<void> {
    if (isHoldChanged && (await this.listReadyAsync(chatId)).some(t => t.delivery === MessageDelivery.Steer))
      await this.showWaitingAsync(chatId);
    await this.sendWaitingAsync(chatId);
  }

  private async steerWaitingAsync(chatId: string): Promise<void> {
    const waiting = await this.listReadyAsync(chatId);
    const answered = await this.context.personFlags.answeredAsync(chatId,
      waiting.filter(t => t.delivery === MessageDelivery.Steer).flatMap(t => t.message.answeredFlagIds));
    const group = this.findGroup(chatId);
    if (this.steering.has(chatId) || Object.isNull(group) || this.untaken.get(chatId) === group)
      return;
    for (const steered of waiting.filter(t => t.delivery === MessageDelivery.Steer && Object.isNull(t.failure) && !t.fromOutside
      && this.state.agentStops.lets(t.id)))
      for (const [item, run] of this.state.replyRuns)
        if (run.isSteerable && group.includes(item) && WaitingSends.steersInto(steered.message, item.message, answered)) {
          const handed = Promise.withResolvers<void>();
          this.steering.set(chatId, handed.promise);
          this.track(chatId, this.steerNextAsync(steered, item.message, run, group).finally(() => handed.resolve()));
          return;
        }
  }

  private async steerNextAsync(listed: WaitingMessage, reply: Message, run: ReplyRun, group: ReplyWork[]): Promise<void> {
    const chatId = listed.chatId;
    let tried = false;
    try {
      const send = new SavingSend(chatId, this.queuedSendOf(listed, async t => {
        await this.returnKeptAsync(listed, t);
      }));
      const waiting = await this.savingSends.followAsync(send, undefined, () => this.takeAsync(t => this.markSteeredAsync(listed, reply, t)));
      tried = true;
      if (!Object.isNull(waiting)) {
        await this.showWaitingAsync(chatId);
        await this.steerIntoAsync(waiting, reply, run);
      }
    }
    catch (error) {
      if (error instanceof SendTakenBackException) {
        await this.showWaitingAsync(chatId);
        return;
      }
      if (!tried)
        this.untaken.set(chatId, group);
      this.log?.write(Resources.formatSteeredMessageNotKept(chatId, Resources.formatFailureKind(error)));
    }
    finally {
      this.steering.delete(chatId);
      this.track(chatId, this.sendChangedAsync(chatId));
    }
  }

  private async markSteeredAsync(listed: WaitingMessage, reply: Message, transaction: SqlTransaction): Promise<WaitingMessage | null> {
    const found = await this.waiting.findAsync(listed.id, transaction);
    if (Object.isNull(found) || found.delivery !== MessageDelivery.Steer || !Object.isNull(found.failure) || found.fromOutside
      || !WaitingSends.steersInto(found.message, reply,
        await this.context.personFlags.answeredAsync(found.chatId, found.message.answeredFlagIds, transaction)))
      return null;
    await this.waiting.updateAsync(found.withFailure(Resources.steerUncertain), transaction);
    return found;
  }

  private async steerIntoAsync(waiting: WaitingMessage, reply: Message, run: ReplyRun): Promise<void> {
    let saved: readonly MessageAttachment[] = [];
    let outcome = SteerOutcome.Refused;
    try {
      saved = this.attachments.save(waiting.message.attachments);
      const flags = Resources.slashCommandPattern.test(waiting.message.text.trim()) ? String.empty
        : await this.context.personFlags.promptOfAsync(waiting.chatId, reply.teammateId, await this.context.instructionEdits.readTextsAsync(),
          waiting.message.answeredFlagIds);
      outcome = SteerOutcome.Unknown;
      const steer = new TurnSteer(AttachmentStore.formatPrompt(waiting.message.text, saved) + flags, saved, flags.length === 0);
      outcome = await run.steer(steer);
      if (outcome === SteerOutcome.Accepted)
        void run.notePersonsMessageAsync(steer);
    }
    catch (error) {
      this.log?.write(Resources.formatWaitingMessageNotSent(waiting.chatId, Resources.formatFailureKind(error)));
    }
    finally {
      if (outcome === SteerOutcome.Unknown) {
        this.uncertainCopies = [...this.uncertainCopies, new HandedSteer(waiting, reply.id, reply.teammateId, saved, outcome, new Date().toISOString())];
        this.going.delete(waiting.id);
        await this.showWaitingAsync(waiting.chatId);
      }
      else
        await this.settleSteerAsync(new HandedSteer(waiting, reply.id, reply.teammateId, saved, outcome, new Date().toISOString()));
    }
  }

  private async settleAgainAsync(isChosen: (steer: HandedSteer) => boolean): Promise<void> {
    const chosen = [...this.unsettled.values()].filter(isChosen);
    for (const { waiting } of chosen) {
      this.going.set(waiting.id, waiting);
      this.unsettled.delete(waiting.id);
    }
    await Promise.all(chosen.map(t => this.settleKeptAsync(t)));
  }

  private async settleKeptAsync(steer: HandedSteer): Promise<void> {
    try {
      await this.settleSteerAsync(steer);
    }
    catch (error) {
      this.log?.write(Resources.formatSteeredMessageNotKept(steer.chatId, Resources.formatFailureKind(error)));
    }
  }

  private async settleSteerAsync(steer: HandedSteer): Promise<void> {
    const { chatId, waiting } = steer;
    let steered: SteeredMessage | null;
    try {
      steered = await this.storeSteerAsync(steer);
    }
    catch (error) {
      this.unsettled.set(waiting.id, steer);
      this.going.delete(waiting.id);
      await this.showWaitingAsync(chatId);
      throw error;
    }
    this.going.delete(waiting.id);
    if (Object.isNull(steered))
      this.discardCopies(steer);
    else {
      this.places.tellInserted(steered.placed);
      if (!Object.isNull(steered.flags))
        this.events.publish(new Event(EventName.PersonFlagsChanged, steered.flags.toJson()));
      await this.removeWaitingFilesAsync(waiting);
    }
    await this.showEndAsync(chatId);
  }

  private async storeSteerAsync(steer: HandedSteer): Promise<SteeredMessage | null> {
    const { chatId, waiting } = steer;
    const params = waiting.message;
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      if (!steer.accepted) {
        await this.waiting.updateAsync(steer.isHeld ? waiting : waiting.withDelivery(MessageDelivery.Queue), transaction);
        return null;
      }
      if (Object.isNull(await this.chats.findAsync(chatId, transaction)))
        return null;
      const mentions = (await this.teammates.listAsync(transaction)).filter(t => params.mentionedTeammateIds.includes(t.id)).map(t => new TeammateMention(t.id, t.name));
      await this.waiting.removeAsync(waiting, transaction);
      const placed = await this.places.insertAsync(chatId, sequence => new Message(Guid.createVersion7().toString(), chatId, sequence, MessageAuthor.User, null,
        MessageStatus.Completed, [new MessageDetail(0, DetailKind.Text, params.text, { [Resources.steeredIntoField]: steer.replyId }, steer.answeredAt)], null,
        steer.answeredAt, null, steer.answeredAt, steer.attachments, null, null, mentions, null), transaction);
      return new SteeredMessage(placed,
        await this.context.personFlags.removeAnsweredAsync(chatId, params.answeredFlagIds, [steer.replyTeammateId], transaction));
    });
  }

  private static goesInto(waiting: WaitingMessage, reply: Message, chat: Chat, answered: readonly PersonFlag[]): boolean {
    return !waiting.fromOutside && waiting.delivery !== MessageDelivery.StopAndSend && !Resources.slashCommandPattern.test(waiting.message.text.trim())
      && ReplyOrder.addressesOnly(waiting, reply.teammateId, chat, answered) && WaitingSends.steersInto(waiting.message, reply, answered);
  }

  private static steersInto(message: MessageSendParams, reply: Message, answered: readonly PersonFlag[]): boolean {
    const called = [...message.mentionedTeammateIds, ...answered.filter(t => message.answeredFlagIds.includes(t.id)).map(t => t.teammateId)];
    if (called.length > 0)
      return called.every(t => t === reply.teammateId);
    return Object.isNull(message.responderTeammateId) || message.responderTeammateId === reply.teammateId;
  }
}
