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
import { JsonObjects } from "../../models/json-objects.js";
import type { ReplyWork } from "../../models/reply-work.js";
import { TurnSteer } from "../../models/turn-steer.js";
import { UrgentTake } from "../../models/urgent-take.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { ChatWakes } from "./chat-wakes.js";
import type { EngineServices } from "./engine-services.js";
import { ParticipantContext } from "./participant-context.js";
import type { ReplyRun } from "./reply-run.js";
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
  private readonly steeringEndsAsync: IUrgentSendsCallbacks["steeringEndsAsync"];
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
    this.steeringEndsAsync = urgent.steeringEndsAsync;
    this.tellUnfinishedAsync = urgent.tellUnfinishedAsync;
  }

  public add(pending: readonly ReplyWork[]): UrgentDelivery | null {
    const [item, ...others] = pending;
    if (Object.isUndefined(item))
      return null;
    if (others.length > 0)
      return UrgentDelivery.SeveralTeammates;
    const reader = this.readerOf(item);
    const run = Object.isNull(reader) ? undefined : this.state.replyRuns.get(reader);
    if (Object.isUndefined(run))
      return UrgentDelivery.NoRunningReply;
    if (this.raisesMode(item, run.requested))
      return UrgentDelivery.NeedsPermission;
    this.waiting = [...this.waiting, item];
    const isGoingIn = run.isSteerable || UrgentSends.goingIn.includes(run.steerHold);
    this.follow(item.message.chatId);
    return isGoingIn ? UrgentDelivery.Handing : UrgentDelivery.Waiting;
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
    await this.steeringEndsAsync(item.message.chatId);
    const prompt = await new ParticipantContext(this.messages, this.teammates, this.chats).createUrgentAsync(item.trigger);
    const reader = this.readerOf(item);
    const run = Object.isNull(reader) ? undefined : this.state.replyRuns.get(reader);
    if (Object.isNull(reader) || Object.isUndefined(run) || !run.isSteerable || item.isEnded || this.state.agentStops.isStopped)
      return false;
    const outcome = this.raisesMode(item, run.requested) ? SteerOutcome.Refused : await this.steerAsync(item, run, prompt);
    if (outcome === SteerOutcome.Held)
      return false;
    this.waiting = this.waiting.filter(t => t !== item);
    if (outcome === SteerOutcome.Accepted)
      await this.takeAsync(item, reader);
    else if (outcome === SteerOutcome.Unknown)
      await this.failAsync(item);
    return true;
  }

  private steerAsync(item: ReplyWork, run: ReplyRun, prompt: string): Promise<SteerOutcome> {
    return run.steer(new TurnSteer(prompt, item.trigger.attachments, false));
  }

  private async takeAsync(item: ReplyWork, reader: ReplyWork): Promise<void> {
    let taken: UrgentTake | null;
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
    for (const message of Object.isNull(taken) ? [] : [taken.message, taken.unread])
      if (!Object.isNull(message))
        this.events.publish(new Event(EventName.MessageUpdated, message.toJson()));
  }

  private async storeAsync(item: ReplyWork, reader: ReplyWork): Promise<UrgentTake | null> {
    const now = new Date().toISOString();
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      const message = await this.messages.findAsync(item.trigger.id, transaction);
      const waiting = await this.messages.findAsync(item.message.id, transaction);
      if (Object.isNull(message) || Object.isNull(waiting))
        return null;
      const read = message.withDetails(message.details.map(t => UrgentSends.readBy(t, reader.message.id, now)));
      const note = new MessageDetail(waiting.details.length, DetailKind.Note, Resources.urgentReadNote, { [ProtocolResources.readByField]: reader.message.id }, now);
      const unread = waiting.status === MessageStatus.Pending ? waiting.withDetail(note).withStatus(MessageStatus.Completed, now) : null;
      await this.messages.updateAsync(read, transaction);
      if (!Object.isNull(unread))
        await this.messages.updateAsync(unread, transaction);
      await this.wakes.takeOverAsync(waiting.id, reader.message.id, transaction);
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
    await this.tellUnfinishedAsync(this.findGroup(item.message.chatId) ?? []);
  }

  private readerOf(item: ReplyWork): ReplyWork | null {
    const group = this.findGroup(item.message.chatId);
    return group?.find(t => t !== item && t.isStarted && !t.isEnded && t.message.teammateId === item.message.teammateId && this.state.replyRuns.has(t)) ?? null;
  }

  private static readBy(detail: MessageDetail, replyId: string, now: string): MessageDetail {
    if (detail.kind !== DetailKind.Text)
      return detail;
    return new MessageDetail(detail.sequence, detail.kind, detail.text,
      { ...JsonObjects.is(detail.payload) ? detail.payload : {}, [Resources.steeredIntoField]: replyId }, now);
  }
}
