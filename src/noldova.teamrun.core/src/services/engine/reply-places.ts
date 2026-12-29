/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import { Event, EventName, type Message, MessagesMovedPayload } from "@noldova/teamrun.protocol";

import { ChatWakeState } from "../../enums/chat-wake-state.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import { MessageFacts } from "../../models/message-facts.js";
import type { MovedMessages } from "../../models/moved-messages.js";
import { PlacedMessage } from "../../models/placed-message.js";
import type { ReplyWork } from "../../models/reply-work.js";
import { WaitingPlace } from "../../models/waiting-place.js";
import type { DatabaseContext } from "../database-context.js";
import type { ChatWakes } from "./chat-wakes.js";
import { ReplyOrder } from "./reply-order.js";
import type { TurnState } from "./turn-state.js";

export class ReplyPlaces {
  private readonly context: DatabaseContext;
  private readonly messages: IMessagesService;
  private readonly wakes: ChatWakes;
  private readonly state: TurnState;
  private readonly events: IEventSink;
  private readonly openWakes: Set<ReplyWork> = new Set();

  public constructor(context: DatabaseContext, messages: IMessagesService, wakes: ChatWakes, state: TurnState, events: IEventSink) {
    this.context = context;
    this.messages = messages;
    this.wakes = wakes;
    this.state = state;
    this.events = events;
  }

  public async lastAsync(chatId: string, transaction: SqlTransaction): Promise<WaitingPlace> {
    return new WaitingPlace(chatId, await this.messages.nextSequenceAsync(chatId, transaction));
  }

  public beforeWaitingAsync(chatId: string, transaction: SqlTransaction): Promise<WaitingPlace> {
    return this.messages.findWaitingPlaceAsync(chatId, this.startedIds(), null, transaction, this.asideIds());
  }

  public async makeRoomAsync(place: WaitingPlace, count: number, transaction: SqlTransaction): Promise<MovedMessages> {
    const moved = await this.messages.makeRoomAsync(place, count, transaction);
    if (moved.isEmpty)
      return moved;
    for (const wake of (await this.wakes.listAsync(ChatWakeState.Ready, transaction)).filter(t => t.chatId === place.chatId)) {
      const from = ReplyOrder.placeOf(wake);
      const to = moved.placeOf(from);
      if (to !== from)
        await this.wakes.updateAsync(wake.withPlace(to, ReplyOrder.rankOf(wake)), transaction);
    }
    return moved;
  }

  public async insertAsync(chatId: string, create: (sequence: number) => Message, transaction: SqlTransaction): Promise<PlacedMessage> {
    const place = await this.beforeWaitingAsync(chatId, transaction);
    const message = create(place.sequence);
    const moved = await this.makeRoomAsync(place, 1, transaction);
    await this.messages.insertAsync(message, transaction);
    return new PlacedMessage(message, moved);
  }

  public async startAsync(item: ReplyWork): Promise<void> {
    const { id, chatId } = item.message;
    this.tell(await this.context.database.connection.runInTransactionAsync(async transaction =>
      this.makeRoomAsync(await this.messages.findWaitingPlaceAsync(chatId, this.startedIds(), id, transaction), 0, transaction)));
  }

  public letAhead(source: Message, precedesReply: boolean, wakeId: string): void {
    for (const item of this.items()) {
      const { id, chatId, teammateId } = item.message;
      if (chatId === source.chatId && teammateId === source.teammateId && (id !== source.id || precedesReply) && item.isStarted && !item.isEnded
        && !item.hasTurnEnded && Object.isNull(item.wake) && this.state.replyRuns.get(item)?.hasWorked !== true)
        item.standAside(wakeId);
    }
  }

  public openWake(wake: ReplyWork): void {
    this.openWakes.add(wake);
  }

  public letWakeEnd(item: ReplyWork): void {
    const { chatId, teammateId } = item.message;
    if (Object.isNull(item.wake))
      for (const { message } of [...this.openWakes].filter(t => t.message.chatId === chatId && t.message.teammateId === teammateId))
        item.standAside(message.id);
  }

  public async showWaitingAsync(wake: ReplyWork): Promise<void> {
    for (const item of this.listBehind(wake.message.id).filter(t => !t.hasTurnEnded)) {
      item.waitTurn();
      const run = this.state.replyRuns.get(item);
      await (Object.isUndefined(run) ? this.restateAsync(item, t => t.withoutStart()) : run.waitTurnAsync());
    }
  }

  public async endWakeAsync(wake: ReplyWork): Promise<void> {
    this.openWakes.delete(wake);
    await this.letGoOnAsync(wake.message.id);
  }

  public async letGoOnAsync(wakeId: string): Promise<void> {
    for (const item of this.listBehind(wakeId))
      await this.standBackAsync(item, [wakeId]);
  }

  public async passUnstartedAsync(item: ReplyWork): Promise<void> {
    const started = [...this.openWakes].filter(t => t.isStarted).map(t => t.message.id);
    await this.standBackAsync(item, item.wakesAhead.filter(t => !started.includes(t)));
  }

  private async standBackAsync(item: ReplyWork, wakeIds: readonly string[]): Promise<void> {
    const { id, chatId } = item.message;
    const moved = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const ended = wakeIds.filter(t => item.wakesAhead.includes(t));
      const isLast = ended.length > 0 && ended.length === item.wakesAhead.length;
      const made = isLast ? await this.makeRoomAsync(await this.messages.findWaitingPlaceAsync(chatId, this.startedIds(), id, transaction, this.asideIds()), 0,
        transaction) : null;
      for (const wakeId of ended)
        item.standBack(wakeId);
      return made;
    });
    if (Object.isNull(moved))
      return;
    this.tell(moved);
    if (item.standsAside || item.hasTurnEnded)
      return;
    const now = new Date().toISOString();
    const run = this.state.replyRuns.get(item);
    if (Object.isUndefined(run)) {
      const startedAt = item.run.startAgain(now);
      item.beginTurn(startedAt);
      await this.restateAsync(item, t => t.withStart(startedAt));
      return;
    }
    item.beginTurn(await run.startAgainAsync(now));
  }

  public tell(moved: MovedMessages, inserted: readonly Message[] = []): void {
    if (moved.isEmpty)
      return;
    for (const item of [...this.state.groups.values(), [...this.state.opening]].flat())
      item.renumber(moved);
    for (const run of this.state.replyRuns.values())
      run.renumber(moved);
    const messages = [...inserted, ...moved.messages].toSorted((t, u) => t.sequence - u.sequence);
    this.events.publish(new Event(EventName.MessagesMoved, new MessagesMovedPayload(moved.chatId, messages).toJson()));
  }

  public tellInserted(placed: PlacedMessage): void {
    this.tell(placed.moved, [placed.message]);
    this.events.publish(new Event(EventName.MessageCreated, placed.message.toJson()));
  }

  private listBehind(wakeId: string): readonly ReplyWork[] {
    return this.items().filter(t => !t.isEnded && t.wakesAhead.includes(wakeId));
  }

  private async restateAsync(item: ReplyWork, apply: (message: Message) => Message): Promise<void> {
    const { id } = item.message;
    const stated = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const stored = await this.messages.findAsync(id, transaction);
      if (Object.isNull(stored) || !MessageFacts.isOpenStatus(stored.status))
        return null;
      const changed = apply(stored);
      await this.messages.updateAsync(changed, transaction);
      return changed;
    });
    if (!Object.isNull(stated))
      this.events.publish(new Event(EventName.MessageUpdated, stated.toJson()));
  }

  private startedIds(): readonly string[] {
    return this.items().filter(t => !t.standsAside && (t.isStarted || t.keepsPlace)).map(t => t.message.id);
  }

  private asideIds(): readonly string[] {
    return this.items().filter(t => t.standsAside).map(t => t.message.id);
  }

  private items(): readonly ReplyWork[] {
    return [...this.state.groups.values()].flat();
  }
}
