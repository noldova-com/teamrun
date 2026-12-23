/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, Event, EventName, MessageDetail, MessageStatus, Resources as ProtocolResources, SteerHold,
  UrgentDelivery } from "@noldova/teamrun.protocol";

import { SteerOutcome } from "../../enums/steer-outcome.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import type { IUrgentSendsCallbacks } from "../../interfaces/i-urgent-sends-callbacks.js";
import type { ReplyWork } from "../../models/reply-work.js";
import { TurnSteer } from "../../models/turn-steer.js";
import { UrgentTake } from "../../models/urgent-take.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { ChatWakes } from "./chat-wakes.js";
import type { EngineServices } from "./engine-services.js";
import { ParticipantContext } from "./participant-context.js";
import { ReplyOrder } from "./reply-order.js";
import type { TurnState } from "./turn-state.js";

export class UrgentSends {
  private static readonly goingIn: readonly (SteerHold | null)[] = [SteerHold.Tool, SteerHold.Question];
  private readonly context: DatabaseContext;
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly teammates: ITeammatesService;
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
  private readonly handing: Map<ReplyWork, Promise<void>> = new Map();
  private readonly missed: Set<ReplyWork> = new Set();
  private waiting: readonly ReplyWork[] = [];

  public constructor(services: EngineServices, state: TurnState, callbacks: IEngineCallbacks, urgent: IUrgentSendsCallbacks, wakes: ChatWakes) {
    this.context = services.context;
    this.chats = services.chats;
    this.messages = services.messages;
    this.teammates = services.teammates;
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
    if (isBehind || Object.isUndefined(run) || !run.isSteerable || item.isEnded || this.state.agentStops.isStopped)
      return false;
    const outcome = await run.steer(new TurnSteer(prompt, item.trigger.attachments, false), () => !this.raisesMode(item, run));
    if (outcome === SteerOutcome.Held)
      return false;
    this.waiting = this.waiting.filter(t => t !== item);
    if (outcome === SteerOutcome.Accepted)
      await this.takeAsync(item, reader);
    else if (outcome === SteerOutcome.Unknown)
      await this.failAsync(item);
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
        && (ReplyOrder.isFromPerson(t.trigger) || ReplyOrder.isUrgent(t.trigger) && t.trigger.sequence < item.trigger.sequence)) === true;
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
      { [ProtocolResources.urgentField]: true, [Resources.steeredIntoField]: reader.message.id }, now)));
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
    const group = this.findGroup(item.message.chatId);
    return group?.find(t => t !== item && t.isStarted && !t.isEnded && t.message.teammateId === item.message.teammateId && this.state.replyRuns.has(t)) ?? item;
  }
}
