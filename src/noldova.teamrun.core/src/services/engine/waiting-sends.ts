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
import { AttachmentInput, type ChatIdParams, type Chat, DetailKind, ErrorCode, Event, EventName, Message, type MessageAttachment, MessageAuthor,
  MessageDelivery, MessageDetail, MessageSendParams, MessageStatus, type PersonFlag, Resources as ProtocolResources, TeammateMention, WaitingMessage,
  type WaitingMessageAddParams, type WaitingMessageEditParams, type WaitingMessageIdParams, WaitingMessagesPayload, WaitingNotice,
  WaitingNoticeKind, type SteerHold } from "@noldova/teamrun.protocol";

import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import { ChatWakeKind } from "../../enums/chat-wake-kind.js";
import { ChatWakeState } from "../../enums/chat-wake-state.js";
import { OwedRemovalKind } from "../../enums/owed-removal-kind.js";
import { SteerOutcome } from "../../enums/steer-outcome.js";
import { Guid } from "../../models/guid.js";
import type { GroupPlace } from "../../models/group-place.js";
import { HandedSteer } from "../../models/handed-steer.js";
import { KeptWaitingFiles } from "../../models/kept-waiting-files.js";
import type { ReplyWork } from "../../models/reply-work.js";
import { SteeredMessage } from "../../models/steered-message.js";
import { TurnSteer } from "../../models/turn-steer.js";
import { WaitingEdit } from "../../models/waiting-edit.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { AttachmentNames } from "../removals/attachment-names.js";
import { AttachmentRemovals } from "../removals/attachment-removals.js";
import { AttachmentStore } from "./attachment-store.js";
import type { ChatWakes } from "./chat-wakes.js";
import type { EngineServices } from "./engine-services.js";
import { MentionCheck } from "./mention-check.js";
import { ReplyOrder } from "./reply-order.js";
import type { ReplyPlaces } from "./reply-places.js";
import type { ReplyRun } from "./reply-run.js";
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
  private readonly held: Set<string> = new Set();
  private readonly unsettled: Map<string, HandedSteer> = new Map();
  private uncertainCopies: readonly HandedSteer[] = [];
  private readonly untaken: Map<string, ReplyWork[]> = new Map();
  private lastWaitingTime: number = 0;
  private readonly requireChatAsync: IEngineCallbacks["requireChatAsync"];
  private readonly sendMessageAsync: IEngineCallbacks["sendMessageAsync"];
  private readonly refuseRaisedModeAsync: IEngineCallbacks["refuseRaisedModeAsync"];
  private readonly wakes: ChatWakes;
  private readonly findGroup: IEngineCallbacks["findGroup"];
  private readonly followUrgent: IEngineCallbacks["followUrgent"];
  private readonly stopAsync: IEngineCallbacks["stopAsync"];
  private readonly isIdleAsync: IEngineCallbacks["isIdleAsync"];
  private readonly beginSending: IEngineCallbacks["beginSending"];
  private readonly endSending: IEngineCallbacks["endSending"];
  private readonly track: IEngineCallbacks["track"];
  private readonly settleSafelyAsync: IEngineCallbacks["settleSafelyAsync"];

  public constructor(services: EngineServices, state: TurnState, callbacks: IEngineCallbacks, wakes: ChatWakes) {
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
    this.requireChatAsync = callbacks.requireChatAsync;
    this.sendMessageAsync = callbacks.sendMessageAsync;
    this.refuseRaisedModeAsync = callbacks.refuseRaisedModeAsync;
    this.findGroup = callbacks.findGroup;
    this.followUrgent = callbacks.followUrgent;
    this.stopAsync = callbacks.stopAsync;
    this.isIdleAsync = callbacks.isIdleAsync;
    this.beginSending = callbacks.beginSending;
    this.endSending = callbacks.endSending;
    this.track = callbacks.track;
    this.settleSafelyAsync = callbacks.settleSafelyAsync;
  }

  public async addWaitingAsync(params: WaitingMessageAddParams, fromOutside: boolean): Promise<WaitingMessage> {
    const chat = await this.requireChatAsync(params.message.chatId);
    const fit = await this.fitWaitingAsync(params.message, chat);
    this.lastWaitingTime = Math.max(Date.now(), this.lastWaitingTime + 1);
    const checked = new WaitingMessage(Guid.createVersion7().toString(), params.delivery, fit, new Date(this.lastWaitingTime).toISOString(), null, fromOutside);
    const added = checked.withMessage(this.keepWaitingFiles(checked.id, fit).message);
    if (!fromOutside)
      this.state.agentStops.ask(added.id);
    await this.waiting.addAsync(added);
    this.untaken.delete(chat.id);
    await this.publishWaitingAsync(chat.id);
    await this.deliverStoredAsync(added, fromOutside);
    return added;
  }

  public async listWaitingAsync(params: ChatIdParams): Promise<WaitingMessagesPayload> {
    const chat = await this.requireChatAsync(params.chatId);
    return this.shownOfAsync(chat.id);
  }

  public async editWaitingAsync(params: WaitingMessageEditParams, fromOutside: boolean): Promise<WaitingMessage> {
    await this.settleAgainAsync(t => t.waiting.id === params.id);
    let withdrew = false;
    const { current, edited, dropped } = await this.context.database.connection.runInTransactionAsync(async (transaction): Promise<WaitingEdit> => {
      const found = await this.requireWaitingAsync(params.id, transaction);
      if (params.message.chatId !== found.chatId)
        throw new ServiceException(ErrorCode.InvalidParams, Resources.formatWaitingMessageOtherChat(found.id, params.message.chatId),
          [found.id, params.message.chatId]);
      const fit = await this.fitWaitingAsync(params.message, await this.requireChatAsync(found.chatId, transaction), transaction);
      const kept = this.keepWaitingFiles(found.id, fit);
      const changed = found.withMessage(kept.message, found.fromOutside || fromOutside);
      await this.waiting.updateAsync(changed, transaction);
      if (fromOutside) {
        this.state.agentStops.withdraw(found.id);
        withdrew = true;
      }
      const held = AttachmentNames.waiting(found.chatId, found.id, kept.files.map(t => t.path));
      const dropped = AttachmentNames.waiting(found.chatId, found.id, found.message.attachments.map(t => t.path).filter(t => !Object.isNull(t)))
        .filter(t => !held.includes(t));
      await this.context.owedRemovals.settleAsync(OwedRemovalKind.Attachment, held, transaction);
      await this.context.owedRemovals.addAsync(OwedRemovalKind.Attachment, dropped, transaction);
      return new WaitingEdit(found, changed, dropped);
    }).catch((error: unknown) => {
      if (withdrew)
        this.state.agentStops.restore(params.id);
      throw error;
    });
    await this.removeWaitingFilesAsync(current, dropped);
    this.untaken.delete(edited.chatId);
    await this.publishWaitingAsync(edited.chatId);
    await this.sendChangedAsync(edited.chatId);
    return edited;
  }

  public async removeWaitingAsync(params: WaitingMessageIdParams): Promise<void> {
    await this.settleAgainAsync(t => t.waiting.id === params.id);
    const current = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const found = await this.requireWaitingAsync(params.id, transaction);
      await this.waiting.removeAsync(found, transaction);
      return found;
    });
    await this.removeWaitingFilesAsync(current);
    this.untaken.delete(current.chatId);
    await this.publishWaitingAsync(current.chatId);
    this.track(current.chatId, this.sendChangedAsync(current.chatId));
  }

  public async sendWaitingNowAsync(params: WaitingMessageIdParams, fromOutside: boolean): Promise<WaitingMessage> {
    await this.settleAgainAsync(t => t.waiting.id === params.id);
    const now = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const current = await this.requireWaitingAsync(params.id, transaction);
      const changed = current.withMessage(current.message).withDelivery(MessageDelivery.StopAndSend);
      await this.waiting.updateAsync(changed, transaction);
      return changed;
    });
    if (!fromOutside)
      this.state.agentStops.ask(now.id);
    this.untaken.delete(now.chatId);
    await this.publishWaitingAsync(now.chatId);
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

  public async sendWaitingAsync(chatId: string): Promise<void> {
    if (this.state.closing || this.steering.has(chatId) || !this.beginSending(chatId))
      return;
    let idle = false;
    let shown = true;
    let taken: WaitingMessage | null = null;
    try {
      await this.settleAgainAsync(t => t.chatId === chatId);
      idle = await this.isIdleAsync(chatId, true);
      if (idle)
        this.discardUncertainCopies(chatId);
      if (idle && !this.state.closing && !this.steering.has(chatId))
        taken = await this.takeAsync(transaction => this.findNextAsync(chatId, transaction));
      if (!Object.isNull(taken))
        shown = await this.showWaitingAsync(chatId);
    }
    catch (error) {
      if (!Object.isNull(taken))
        this.held.delete(taken.id);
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
      this.held.delete(next.id);
      await this.removeWaitingFilesAsync(next);
      if (!shown)
        await this.showWaitingAsync(chatId);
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
      const waiting = await this.listShownAsync(chat.id, transaction);
      const answered = await this.context.personFlags.answeredAsync(chat.id, waiting.flatMap(t => t.message.answeredFlagIds), transaction);
      return ReplyOrder.nextMessage(waiting.filter(t => this.state.agentStops.lets(t.id)), chat, busy, answered);
    });
    if (Object.isNull(next))
      return false;
    await this.showWaitingAsync(chat.id);
    try {
      await this.sendNextAsync(next, place);
      this.held.delete(next.id);
      await this.removeWaitingFilesAsync(next);
    }
    catch (error) {
      return await this.keepUnsentAsync(next, error, false);
    }
    return true;
  }

  private async sendChangedAsync(chatId: string): Promise<void> {
    try {
      await this.sendWaitingAsync(chatId);
    }
    finally {
      this.followUrgent(chatId);
    }
  }

  private async sendNextAsync(next: WaitingMessage, place: GroupPlace | null = null): Promise<void> {
    if (next.fromOutside)
      await this.refuseRaisedModeAsync(next.message);
    await this.sendMessageAsync(next.message, null, null, undefined, null, next.fromOutside, null, next.id, place);
  }

  private async keepUnsentAsync(next: WaitingMessage, error: unknown, sendsNext: boolean = true): Promise<boolean> {
    const chatId = next.chatId;
    let kept = false;
    try {
      this.log?.write(Resources.formatWaitingMessageNotSent(chatId, Resources.formatFailureKind(error)));
    }
    finally {
      await this.settleSafelyAsync(chatId, async () => {
        try {
          await this.keepFailureAsync(next, error instanceof ServiceException ? error.message : Resources.waitingMessageNotSent);
          kept = true;
        }
        finally {
          this.held.delete(next.id);
          await this.showWaitingAsync(chatId);
        }
        if (sendsNext)
          await this.sendWaitingAsync(chatId);
      });
    }
    return kept;
  }

  private async keepFailureAsync(next: WaitingMessage, failure: string): Promise<void> {
    const waits = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const found = await this.waiting.findAsync(next.id, transaction);
      if (!Object.isNull(found))
        await this.waiting.updateAsync(found.withFailure(failure), transaction);
      return !Object.isNull(found);
    });
    if (!waits)
      await this.removeWaitingFilesAsync(next);
  }

  private async findNextAsync(chatId: string, transaction: SqlTransaction): Promise<WaitingMessage | null> {
    return (await this.listShownAsync(chatId, transaction)).find(t => Object.isNull(t.failure) && this.state.agentStops.lets(t.id)) ?? null;
  }

  private async takeAsync(findAsync: (transaction: SqlTransaction) => Promise<WaitingMessage | null>): Promise<WaitingMessage | null> {
    const taken: WaitingMessage[] = [];
    try {
      return await this.context.database.connection.runInTransactionAsync(async transaction => {
        const found = await findAsync(transaction);
        if (!Object.isNull(found)) {
          this.held.add(found.id);
          taken.push(found);
        }
        return found;
      });
    }
    catch (error) {
      for (const item of taken)
        this.held.delete(item.id);
      throw error;
    }
  }

  private async listShownAsync(chatId: string, transaction?: SqlTransaction): Promise<readonly WaitingMessage[]> {
    return (await this.waiting.listAsync(chatId, transaction)).filter(t => !this.held.has(t.id));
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
      message.mentionedTeammateIds, message.responderTeammateId, message.senderToken, message.wakeWhenDone, message.answeredFlagIds), kept);
  }

  private async fitWaitingAsync(message: MessageSendParams, chat: Chat, transaction?: SqlTransaction): Promise<MessageSendParams> {
    if (!Object.isNull(message.senderToken))
      throw new ArgumentException(ProtocolResources.waitingFromPersonOnly, ProtocolResources.messageField);
    if (!Object.isNull(chat.organizationChat))
      return new MessageSendParams(message.chatId, message.text, message.requested, message.providerId, message.attachments, [], message.responderTeammateId,
        message.senderToken, message.wakeWhenDone, message.answeredFlagIds);
    const available = (await this.teammates.listAsync(transaction)).map(t => new TeammateMention(t.id, t.name));
    if (!MentionCheck.matches(message.text, message.mentionedTeammateIds, available, false))
      throw new ServiceException(ErrorCode.Conflict, Resources.waitingMentionsMismatch, []);
    return message;
  }

  private async requireWaitingAsync(id: string, transaction: SqlTransaction): Promise<WaitingMessage> {
    const found = await this.waiting.findAsync(id, transaction);
    if (Object.isNull(found) || this.held.has(id))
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
    return new WaitingMessagesPayload(chatId, (await this.listShownAsync(chatId)).map(t => t.withHold(this.holdOf(t))), false, await this.listNoticesAsync(chatId));
  }

  private async listNoticesAsync(chatId: string): Promise<readonly WaitingNotice[]> {
    if (!this.state.agentStops.isStopped)
      return [];
    const ready = (await this.wakes.listAsync(ChatWakeState.Ready)).filter(t => t.chatId === chatId && t.kind !== ChatWakeKind.Reminder);
    return Promise.all(ready.map(async t => {
      if (t.kind === ChatWakeKind.Reply)
        return new WaitingNotice(t.id, WaitingNoticeKind.Chat, (await this.chats.findAsync(t.watchedChatId))?.title ?? null);
      const name = t.view?.[ProtocolResources.nameField];
      return new WaitingNotice(t.id, t.kind === ChatWakeKind.Command ? WaitingNoticeKind.Command : WaitingNoticeKind.SubAgent,
        Object.isString(name) ? name : null);
    }));
  }

  private async deliverStoredAsync(message: WaitingMessage, fromOutside: boolean): Promise<void> {
    try {
      await this.deliverWaitingAsync(message, fromOutside);
    }
    catch (error) {
      this.log?.write(Resources.formatWaitingMessageNotDelivered(message.chatId, Resources.formatFailureKind(error)));
    }
  }

  private async deliverWaitingAsync(message: WaitingMessage, fromOutside: boolean): Promise<void> {
    const group = this.findGroup(message.chatId);
    if (message.delivery === MessageDelivery.StopAndSend && !Object.isNull(group) && this.state.agentStops.interrupts(message.id, fromOutside))
      for (const item of group)
        await this.stopAsync(item);
    else
      await this.sendWaitingAsync(message.chatId);
  }

  private holdOf(waiting: WaitingMessage): SteerHold | null {
    const group = this.findGroup(waiting.chatId);
    if (waiting.delivery !== MessageDelivery.Steer || waiting.fromOutside || Object.isNull(group))
      return null;
    for (const [item, run] of this.state.replyRuns)
      if (group.includes(item) && !Object.isNull(run.steerHold) && WaitingSends.steersInto(waiting.message, item.message, []))
        return run.steerHold;
    return null;
  }

  public async followSteeringAsync(chatId: string, isHoldChanged: boolean): Promise<void> {
    if (isHoldChanged && (await this.listShownAsync(chatId)).some(t => t.delivery === MessageDelivery.Steer))
      await this.showWaitingAsync(chatId);
    await this.sendWaitingAsync(chatId);
  }

  private async steerWaitingAsync(chatId: string): Promise<void> {
    const waiting = await this.listShownAsync(chatId);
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
      const waiting = await this.takeAsync(transaction => this.markSteeredAsync(listed, reply, transaction));
      tried = true;
      if (!Object.isNull(waiting))
        await this.steerIntoAsync(waiting, reply, run);
    }
    catch (error) {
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
      await this.showWaitingAsync(waiting.chatId);
      saved = this.attachments.save(waiting.message.attachments);
      const flags = Resources.slashCommandPattern.test(waiting.message.text.trim()) ? String.empty
        : await this.context.personFlags.promptOfAsync(waiting.chatId, reply.teammateId, await this.context.instructionEdits.readTextsAsync(),
          waiting.message.answeredFlagIds);
      outcome = SteerOutcome.Unknown;
      outcome = await run.steer(new TurnSteer(AttachmentStore.formatPrompt(waiting.message.text, saved) + flags, saved, flags.length === 0));
    }
    catch (error) {
      this.log?.write(Resources.formatWaitingMessageNotSent(waiting.chatId, Resources.formatFailureKind(error)));
    }
    finally {
      if (outcome === SteerOutcome.Unknown) {
        this.uncertainCopies = [...this.uncertainCopies, new HandedSteer(waiting, reply.id, reply.teammateId, saved, outcome, new Date().toISOString())];
        this.held.delete(waiting.id);
        await this.showWaitingAsync(waiting.chatId);
      }
      else
        await this.settleSteerAsync(new HandedSteer(waiting, reply.id, reply.teammateId, saved, outcome, new Date().toISOString()));
    }
  }

  private async settleAgainAsync(isChosen: (steer: HandedSteer) => boolean): Promise<void> {
    const chosen = [...this.unsettled.values()].filter(isChosen);
    for (const { waiting } of chosen) {
      this.held.add(waiting.id);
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
      this.held.delete(waiting.id);
      await this.showWaitingAsync(chatId);
      throw error;
    }
    this.held.delete(waiting.id);
    if (Object.isNull(steered))
      this.discardCopies(steer);
    else {
      this.places.tellInserted(steered.placed);
      if (!Object.isNull(steered.flags))
        this.events.publish(new Event(EventName.PersonFlagsChanged, steered.flags.toJson()));
      await this.removeWaitingFilesAsync(waiting);
    }
    await this.showWaitingAsync(chatId);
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

  private static steersInto(message: MessageSendParams, reply: Message, answered: readonly PersonFlag[]): boolean {
    if (answered.some(t => message.answeredFlagIds.includes(t.id) && t.teammateId !== reply.teammateId))
      return false;
    const named = Object.isNull(message.responderTeammateId) ? message.mentionedTeammateIds : [...message.mentionedTeammateIds, message.responderTeammateId];
    return named.length === 0 || (!Object.isNull(reply.teammateId) && named.includes(reply.teammateId));
  }
}
