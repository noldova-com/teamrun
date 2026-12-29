/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ChatMemberParams, Event, EventName, type Teammate, TeammateFallback } from "@noldova/teamrun.protocol";

import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import type { AnswerLimit } from "../../models/answer-limit.js";
import { AutomationUsage } from "../../models/automation-usage.js";
import type { ReplyWork } from "../../models/reply-work.js";
import { UsageHandOff } from "../../models/usage-hand-off.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { AccountOrders } from "../sustain/account-orders.js";
import type { SustainRouter } from "../sustain/sustain-router.js";
import type { ChatWakes } from "./chat-wakes.js";
import type { EngineServices } from "./engine-services.js";
import type { ReplyAccounts } from "./reply-accounts.js";
import type { ReplyPlaces } from "./reply-places.js";
import type { TurnState } from "./turn-state.js";

export class UsageHandOffs {
  private readonly context: DatabaseContext;
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly teammates: ITeammatesService;
  private readonly events: IEventSink;
  private readonly places: ReplyPlaces;
  private readonly state: TurnState;
  private readonly sustain: SustainRouter;
  private readonly wakes: ChatWakes;
  private readonly readHopLimit: () => number;
  private readonly readTurnLimit: () => number;
  private readonly accounts: ReplyAccounts;
  private readonly orders: AccountOrders;
  private readonly cancelPendingAsync: IEngineCallbacks["cancelPendingAsync"];
  private readonly prepareTeammateReplyAsync: IEngineCallbacks["prepareTeammateReplyAsync"];
  private readonly unkeptFallbacksAsync: IEngineCallbacks["unkeptFallbacksAsync"];
  private readonly answerLimitAsync: IEngineCallbacks["answerLimitAsync"];

  public constructor(services: EngineServices, state: TurnState, sustain: SustainRouter, accounts: ReplyAccounts, orders: AccountOrders,
    callbacks: IEngineCallbacks, wakes: ChatWakes,
    readHopLimit: () => number, readTurnLimit: () => number) {
    this.context = services.context;
    this.chats = services.chats;
    this.messages = services.messages;
    this.teammates = services.teammates;
    this.events = services.events;
    this.places = services.places;
    this.state = state;
    this.sustain = sustain;
    this.wakes = wakes;
    this.readHopLimit = readHopLimit;
    this.readTurnLimit = readTurnLimit;
    this.accounts = accounts;
    this.orders = orders;
    this.cancelPendingAsync = callbacks.cancelPendingAsync;
    this.prepareTeammateReplyAsync = callbacks.prepareTeammateReplyAsync;
    this.unkeptFallbacksAsync = callbacks.unkeptFallbacksAsync;
    this.answerLimitAsync = callbacks.answerLimitAsync;
  }

  public async handOffUsageAsync(item: ReplyWork, work: ReplyWork[], index: number): Promise<boolean> {
    const reply = item.message;
    const teammate = await this.teammates.findAsync(reply.teammateId);
    const answerLimit = await this.answerLimitAsync(reply);
    if (Object.isNull(teammate) || !await this.handsOffInAsync(teammate, reply.chatId) || !await this.isOutAsync(teammate, reply.chatId, answerLimit))
      return false;
    const order = teammate.usageHandOffs;
    const candidates: Teammate[] = [];
    for (const candidate of await this.teammates.listAsync())
      if (order.includes(candidate.id) && (await this.accounts.nextInAsync(candidate, reply.chatId, answerLimit)).canReply
        && !await this.isOutAsync(candidate, reply.chatId, answerLimit))
        candidates.push(candidate);
    if (item.run.isStoppedByPerson) {
      await this.cancelPendingAsync(item);
      return true;
    }
    const target = candidates.toSorted((a, b) => order.indexOf(a.id) - order.indexOf(b.id))[0] ?? null;
    const limit = this.readHopLimit();
    const turnLimit = this.readTurnLimit();
    const to = Object.isNull(target) || item.hop >= limit || item.turns >= turnLimit ? null : target;
    const stop = item.hop >= limit ? Resources.formatUsageChainStopped(teammate.name, limit) : Resources.formatUsageChainTurnsStopped(teammate.name, turnLimit);
    const text = Object.isNull(target) ? Resources.formatUsageNoOneLeft(teammate.name)
      : Object.isNull(to) ? stop : Resources.formatUsageHandedOff(teammate.name, to.name);
    const now = new Date().toISOString();
    const ended = reply.withUsageHandOff(text, !Object.isNull(to), now);
    const { next, member, moved } = await this.context.database.connection.runInTransactionAsync(async transaction => {
      await this.messages.updateAsync(ended, transaction);
      const place = await this.places.beforeWaitingAsync(reply.chatId, transaction);
      const prepared = Object.isNull(to) || work.some(t => t.message.teammateId === to.id && t.trigger.id === item.trigger.id) ? null
        : await this.prepareTeammateReplyAsync(to, item.trigger, place.sequence, now, item.hop + 1,
          item.turns + 1, item.chain, null, transaction);
      const next = reply.isAwaited && !Object.isNull(prepared) ? prepared.withAwaited() : prepared;
      const joining = Object.isNull(next) || Object.isNull(to) ? null : new ChatMemberParams(reply.chatId, to.id);
      const member = Object.isNull(joining) || !Object.isNull(await this.chats.findMemberAsync(joining, transaction)) ? null : joining;
      if (!Object.isNull(member))
        await this.chats.addMemberAsync(member, transaction);
      const moved = await this.places.makeRoomAsync(place, Object.isNull(next) ? 0 : 1, transaction);
      if (!Object.isNull(next)) {
        await this.messages.insertAsync(next.message, transaction);
        await this.wakes.takeOverAsync(reply.id, next.message.id, transaction);
      }
      return new UsageHandOff(next, member, moved);
    });
    this.places.tell(moved, Object.isNull(next) ? [] : [next.message]);
    if (!Object.isNull(next)) {
      next.standIn(item);
      work.splice(index + 1, 0, next);
      this.state.follow(next);
      item.run.passStopTo(next.run);
    }
    this.events.publish(new Event(EventName.MessageUpdated, ended.toJson()));
    if (!Object.isNull(next))
      this.events.publish(new Event(EventName.MessageCreated, next.message.toJson()));
    if (!Object.isNull(member))
      this.events.publish(new Event(EventName.StateInvalidated, null));
    item.end();
    return true;
  }

  public async usageOfAsync(teammateId: string, chatId: string | null, limit: AnswerLimit): Promise<AutomationUsage | null> {
    const called = await this.teammates.findAsync(teammateId);
    if (Object.isNull(called) || await this.hasUsageAsync(called, chatId, limit))
      return null;
    const spares = await this.handsOffInAsync(called, chatId) ? await this.teammates.listAsync() : [];
    for (const candidate of spares)
      if (called.usageHandOffs.includes(candidate.id) && await this.hasUsageAsync(candidate, chatId, limit)
        && (Object.isNull(chatId) || (await this.accounts.nextInAsync(candidate, chatId, limit)).canReply))
        return null;
    const teammate = Object.isNull(chatId) ? called : await this.chats.teammateInAsync(called, chatId);
    return new AutomationUsage(await this.sustain.resetOfAsync(new TeammateFallback(teammate.providerId, teammate.model)));
  }

  private async handsOffInAsync(teammate: Teammate, chatId: string | null): Promise<boolean> {
    return teammate.usageHandOffs.length > 0
      && (Object.isNull(chatId) || Object.isNullOrUndefined((await this.chats.findAsync(chatId))?.organizationChat));
  }

  private async hasUsageAsync(teammate: Teammate, chatId: string | null, limit: AnswerLimit): Promise<boolean> {
    if (!Object.isNull(chatId))
      return !await this.isOutAsync(teammate, chatId, limit);
    const following = await this.orders.followingAsync(teammate);
    return !await this.sustain.isOutAsync(following, new Set(), this.sustain.pinnedOf(following, null));
  }

  private async isOutAsync(called: Teammate, chatId: string, limit: AnswerLimit): Promise<boolean> {
    const teammate = await this.orders.followingAsync(await this.chats.teammateInAsync(called, chatId));
    const member = await this.chats.findMemberAsync(new ChatMemberParams(chatId, called.id));
    return await this.sustain.isOutAsync(teammate, await this.unkeptFallbacksAsync(teammate, chatId, limit), this.sustain.pinnedOf(teammate, member));
  }
}
