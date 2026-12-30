/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ServiceException } from "@noldova/teamrun.services";
import { DetailKind, ErrorCode, Event, EventName, LeftMessage, type Message, MessageAuthor, MessageDetail, MessageIdParams, MessageStatus,
  Resources as ProtocolResources, SteerHold, UrgentDelivery, WaitingMessagesTaken } from "@noldova/teamrun.protocol";

import { SteerOutcome } from "../../enums/steer-outcome.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import type { IUrgentSendsCallbacks } from "../../interfaces/i-urgent-sends-callbacks.js";
import type { ReplyWork } from "../../models/reply-work.js";
import { JsonObjects } from "../../models/json-objects.js";
import { TurnSteer } from "../../models/turn-steer.js";
import { UrgentTake } from "../../models/urgent-take.js";
import { WaitingSender } from "../../models/waiting-sender.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import type { ChatWakes } from "./chat-wakes.js";
import type { EngineServices } from "./engine-services.js";
import { ParticipantContext } from "./participant-context.js";
import { ReplyOrder } from "./reply-order.js";
import { ReplyOrigins } from "./reply-origins.js";
import type { TurnState } from "./turn-state.js";

export class UrgentSends {
  private static readonly goingIn: readonly (SteerHold | null)[] = [SteerHold.Tool, SteerHold.Question];
  private readonly context: DatabaseContext;
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly teammates: ITeammatesService;
  private readonly registry: ProviderKindRegistry;
  private readonly events: IEventSink;
  private readonly log: ILog | null;
  private readonly state: TurnState;
  private readonly wakes: ChatWakes;
  private readonly findGroup: IEngineCallbacks["findGroup"];
  private readonly track: IEngineCallbacks["track"];
  private readonly raisesMode: IUrgentSendsCallbacks["raisesMode"];
  private readonly noteStep: IUrgentSendsCallbacks["noteStep"];
  private readonly personGoesFirstAsync: IUrgentSendsCallbacks["personGoesFirstAsync"];
  private readonly tellUnfinishedAsync: IUrgentSendsCallbacks["tellUnfinishedAsync"];
  private readonly showWaitingAsync: IUrgentSendsCallbacks["showWaitingAsync"];
  private readonly handing: Map<ReplyWork, Promise<void>> = new Map();
  private readonly missed: Set<ReplyWork> = new Set();
  private readonly marking: Map<ReplyWork, Promise<Message>> = new Map();
  private readonly told: Map<string, string> = new Map();
  private waiting: readonly ReplyWork[] = [];

  public constructor(services: EngineServices, state: TurnState, callbacks: IEngineCallbacks, urgent: IUrgentSendsCallbacks, wakes: ChatWakes) {
    this.context = services.context;
    this.chats = services.chats;
    this.messages = services.messages;
    this.teammates = services.teammates;
    this.registry = services.registry;
    this.events = services.events;
    this.log = services.log;
    this.state = state;
    this.wakes = wakes;
    this.findGroup = callbacks.findGroup;
    this.track = callbacks.track;
    this.raisesMode = urgent.raisesMode;
    this.noteStep = urgent.noteStep;
    this.personGoesFirstAsync = urgent.personGoesFirstAsync;
    this.tellUnfinishedAsync = urgent.tellUnfinishedAsync;
    this.showWaitingAsync = urgent.showWaitingAsync;
  }

  public async addAsync(pending: readonly ReplyWork[]): Promise<UrgentDelivery | null> {
    const [item, ...others] = pending;
    if (Object.isUndefined(item))
      return null;
    if (others.length > 0)
      return UrgentDelivery.SeveralTeammates;
    const run = this.state.replyRuns.get(this.readerOf(item));
    if (Object.isUndefined(run))
      return UrgentDelivery.NoRunningReply;
    if (this.raisesMode(item, run))
      return UrgentDelivery.NeedsPermission;
    this.waiting = [...this.waiting, item];
    const isGoingIn = run.isSteerable || UrgentSends.goingIn.includes(run.steerHold);
    this.follow(item.message.chatId);
    return isGoingIn && await this.goesNowAsync(item) ? UrgentDelivery.Handing : UrgentDelivery.Waiting;
  }

  public async steerAsync(params: MessageIdParams): Promise<Message> {
    const item = await this.requireWaitingAsync(params.messageId);
    if (this.waiting.includes(item))
      return item.trigger;
    const earlier = this.marking.get(item);
    if (!Object.isUndefined(earlier))
      return await earlier;
    const refusal = this.steerRefusalOf(item);
    if (!Object.isNull(refusal))
      throw new ServiceException(ErrorCode.Conflict, refusal, [params.messageId]);
    return await this.steerNowAsync(item);
  }

  public waitingFor(reader: ReplyWork): readonly ReplyWork[] {
    return [...this.state.groups.values()].flat().filter(t => t !== reader && t.message.chatId === reader.message.chatId
      && t.message.teammateId === reader.message.teammateId && !t.isStarted && !t.isEnded && !t.continuesWork
      && t.trigger.author === MessageAuthor.User && !ReplyOrigins.isNotice(t.trigger));
  }

  public async takeAllAsync(reader: ReplyWork, personLeft: boolean): Promise<WaitingMessagesTaken> {
    const waiting = this.waitingFor(reader);
    const isBehind = personLeft || waiting.some(t => ReplyOrder.isFromPerson(t.trigger));
    const others = waiting.filter(t => !this.isOnItsWay(t));
    const left: LeftMessage[] = [];
    let taken = waiting.length - others.length;
    for (const item of others) {
      if (item.isStarted || item.isEnded)
        continue;
      const isGoing = this.isOnItsWay(item);
      const reason = isGoing ? null : this.steerRefusalOf(item) ?? (isBehind ? Resources.personGoesFirst : null);
      if (!Object.isNull(reason)) {
        left.push(new LeftMessage(WaitingSender.of(item.trigger).name, reason));
        continue;
      }
      if (!isGoing)
        await this.steerNowAsync(item);
      taken += 1;
    }
    return new WaitingMessagesTaken(0, taken, left);
  }

  public isOnItsWay(item: ReplyWork): boolean {
    return this.marking.has(item) || this.waiting.includes(item) || this.handing.has(item);
  }

  public steerableIn(chatId: string): readonly string[] {
    return (this.findGroup(chatId) ?? []).filter(t => !t.isStarted && !t.isEnded && Object.isNull(this.steerRefusalOf(t))).map(t => t.message.id);
  }

  public tellSteerable(chatId: string): void {
    const steerable = this.steerableIn(chatId).join();
    if (this.state.closing || steerable === (this.told.get(chatId) ?? String.empty))
      return;
    if (steerable.length > 0)
      this.told.set(chatId, steerable);
    else
      this.told.delete(chatId);
    this.track(chatId, this.showWaitingAsync(chatId).then(() => undefined));
  }

  public resume(work: readonly ReplyWork[]): void {
    this.waiting = [...this.waiting, ...work.filter(t => ReplyOrder.isSteered(t.trigger))].toSorted((t, u) => t.trigger.sequence - u.trigger.sequence);
  }

  public handingOf(item: ReplyWork): Promise<void> | null {
    return this.handing.get(item) ?? null;
  }

  public follow(chatId: string): void {
    this.waiting = this.waiting.filter(t => !t.isStarted && !t.isEnded);
    const served = new Set<string | null>();
    for (const item of this.waiting.filter(t => t.message.chatId === chatId)) {
      if (served.has(item.message.teammateId))
        continue;
      served.add(item.message.teammateId);
      if (this.handing.has(item)) {
        this.missed.add(item);
        continue;
      }
      const ended = Promise.withResolvers<void>();
      this.handing.set(item, ended.promise);
      this.track(chatId, this.handAsync(item).finally(() => ended.resolve()));
    }
  }

  private async steerNowAsync(item: ReplyWork): Promise<Message> {
    const marked = this.steerOnceAsync(item).finally(() => this.marking.delete(item));
    this.marking.set(item, marked);
    return await marked;
  }

  private async steerOnceAsync(item: ReplyWork): Promise<Message> {
    const message = await this.markAsync(item, true);
    this.resume([item]);
    this.follow(item.message.chatId);
    return message;
  }

  private async requireWaitingAsync(replyId: string): Promise<ReplyWork> {
    const reply = await this.messages.findAsync(replyId);
    if (Object.isNull(reply))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatMessageNotFound(replyId), [replyId]);
    const item = this.findGroup(reply.chatId)?.find(t => t.message.id === replyId && !t.isStarted && !t.isEnded);
    if (Object.isUndefined(item))
      throw new ServiceException(ErrorCode.Conflict, Resources.formatReplyNotWaiting(replyId), [replyId, ProtocolResources.messageSentRefusal]);
    return item;
  }

  private steerRefusalOf(item: ReplyWork): string | null {
    const { trigger } = item;
    const run = this.state.replyRuns.get(this.readerOf(item));
    if (trigger.author !== MessageAuthor.User || ReplyOrder.isFromPerson(trigger) || ReplyOrigins.isNotice(trigger) || ReplyOrder.isUrgent(trigger) || trigger.mentions.length > 1
      || item.continuesWork || Object.isUndefined(run) || !this.registry.get(run.requested.kind).descriptor.takesSteers)
      return Resources.messageNotSteerable;
    if (!UrgentSends.asksOnce(item))
      return Resources.steerJoinedByHandOff;
    if (run.steerHold === SteerHold.ReplyEnd)
      return Resources.steerOnlyAtReplyEnd;
    return this.raisesMode(item, run) ? Resources.steerNeedsPermission : null;
  }

  private async markAsync(item: ReplyWork, isSteered: boolean): Promise<Message> {
    const details = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const marked = item.trigger.details.map(t => new MessageDetail(t.sequence, t.kind, t.text,
        JsonObjects.with(t.payload, ProtocolResources.steeredField, isSteered && UrgentSends.asksOnce(item)), t.createdAt));
      await this.messages.updateAsync(item.trigger.withDetails(marked), transaction);
      return marked;
    });
    item.markTrigger(details);
    this.events.publish(new Event(EventName.MessageUpdated, item.trigger.toJson()));
    return item.trigger;
  }

  private async handAsync(item: ReplyWork): Promise<void> {
    let isAgain = false;
    try {
      isAgain = await this.handOnceAsync(item);
    }
    catch (error) {
      this.log?.write(Resources.formatWaitingMessageNotSent(item.message.chatId, Resources.formatFailureKind(error)));
    }
    finally {
      this.handing.delete(item);
      if (this.missed.delete(item) || isAgain)
        this.follow(item.message.chatId);
    }
  }

  private async handOnceAsync(item: ReplyWork): Promise<boolean> {
    const prompt = await new ParticipantContext(this.messages, this.teammates, this.chats).createUrgentAsync(item.trigger);
    const isBehind = await this.isBehindAsync(item, true);
    const reader = this.readerOf(item);
    const run = this.state.replyRuns.get(reader);
    if (isBehind || !UrgentSends.asksOnce(item) || Object.isUndefined(run) || !run.isSteerable || item.isEnded || this.state.agentStops.isStopped)
      return false;
    const outcome = await run.steer(new TurnSteer(prompt, item.trigger.attachments, false), () => !this.raisesMode(item, run));
    if (outcome === SteerOutcome.Held)
      return false;
    this.waiting = this.waiting.filter(t => t !== item);
    if (outcome === SteerOutcome.Accepted)
      await this.takeAsync(item, reader);
    else if (outcome === SteerOutcome.Unknown)
      await this.failAsync(item);
    else if (ReplyOrder.isSteered(item.trigger))
      await this.markAsync(item, false);
    return true;
  }

  private async goesNowAsync(item: ReplyWork): Promise<boolean> {
    try {
      return !await this.isBehindAsync(item, false);
    }
    catch (error) {
      this.log?.write(Resources.formatUrgentDeliveryNotRead(item.message.chatId, Resources.formatFailureKind(error)));
      return false;
    }
  }

  private async isBehindAsync(item: ReplyWork, waits: boolean): Promise<boolean> {
    return await this.personGoesFirstAsync(item.message, waits)
      || this.findGroup(item.message.chatId)?.some(t => t !== item && t.message.teammateId === item.message.teammateId && !t.isStarted && !t.isEnded
        && (ReplyOrder.isFromPerson(t.trigger) || ReplyOrder.goesIntoReply(t.trigger) && UrgentSends.asksOnce(t) && t.trigger.sequence < item.trigger.sequence)) === true;
  }

  private async takeAsync(item: ReplyWork, reader: ReplyWork): Promise<void> {
    let taken: UrgentTake;
    try {
      taken = await this.storeAsync(item, reader);
    }
    catch (error) {
      this.log?.write(Resources.formatSteeredMessageNotKept(item.message.chatId, Resources.formatFailureKind(error)));
      await this.failAsync(item);
      return;
    }
    reader.takeIn(item);
    this.noteStep(reader);
    item.end();
    for (const message of [taken.message, taken.unread])
      if (!Object.isNull(message))
        this.events.publish(new Event(EventName.MessageUpdated, message.toJson()));
  }

  private async storeAsync(item: ReplyWork, reader: ReplyWork): Promise<UrgentTake> {
    const now = new Date().toISOString();
    const read = item.trigger.withDetails(item.trigger.details.map(t => new MessageDetail(t.sequence, t.kind, t.text,
      JsonObjects.with(t.payload, Resources.steeredIntoField, reader.message.id), now)));
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      const waiting = await this.messages.findAsync(item.message.id, transaction);
      const unread = waiting?.status === MessageStatus.Pending
        ? waiting.withDetail(new MessageDetail(waiting.details.length, DetailKind.Note, Resources.urgentReadNote,
          { [ProtocolResources.readByField]: reader.message.id }, now)).withStatus(MessageStatus.Completed, now)
        : null;
      await this.messages.updateAsync(read, transaction);
      if (!Object.isNull(unread))
        await this.messages.updateAsync(unread, transaction);
      await this.wakes.takeOverAsync(item.message.id, reader.message.id, transaction, item.trigger.id);
      await this.context.works.readIntoAsync(item.trigger, item.message, reader.message.id, transaction);
      return new UrgentTake(read, unread);
    });
  }

  private async failAsync(item: ReplyWork): Promise<void> {
    try {
      const now = new Date().toISOString();
      const failed = await this.context.database.connection.runInTransactionAsync(async transaction => {
        const waiting = await this.messages.findAsync(item.message.id, transaction);
        if (waiting?.status !== MessageStatus.Pending)
          return null;
        const error = new MessageDetail(waiting.details.length, DetailKind.Error, Resources.urgentUncertain, null, now);
        const ended = waiting.withStart(now).withDetail(error).withStatus(MessageStatus.Failed, now);
        await this.messages.updateAsync(ended, transaction);
        return ended;
      });
      if (!Object.isNull(failed))
        this.events.publish(new Event(EventName.MessageUpdated, failed.toJson()));
    }
    finally {
      item.end();
    }
    const group = this.findGroup(item.message.chatId);
    if (!Object.isNull(group))
      await this.tellUnfinishedAsync(group);
  }

  private readerOf(item: ReplyWork): ReplyWork {
    const running = this.findGroup(item.message.chatId)?.filter(t => t !== item && t.isStarted && !t.isEnded
      && t.message.teammateId === item.message.teammateId && this.state.replyRuns.has(t));
    return running?.find(t => !t.standsAside && this.state.replyRuns.get(t)?.isTurnOpen === true) ?? running?.at(0) ?? item;
  }

  private static asksOnce(item: ReplyWork): boolean {
    return item.handOffs.length === 0 && item.standsFor.length === 0 && !item.expectsHandOff;
  }
}
