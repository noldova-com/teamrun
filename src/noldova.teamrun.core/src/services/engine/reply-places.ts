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
  private readonly endedWakes: WeakSet<ReplyWork> = new WeakSet();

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

  public letAhead(source: Message, precedesReply: boolean): void {
    for (const item of this.items()) {
      const { id, chatId, teammateId } = item.message;
      if (chatId === source.chatId && teammateId === source.teammateId && (id !== source.id || precedesReply) && item.isStarted && !item.isEnded
        && Object.isNull(item.wake) && this.state.replyRuns.get(item)?.hasWorked !== true)
        item.standAside();
    }
  }

  public letWakeEnd(item: ReplyWork, followed: ReadonlyMap<ReplyWork, unknown>): void {
    if (Object.isNull(item.wake) && [...followed.keys()].some(t => this.isOpenWakeOf(t, item)))
      item.standAside();
  }

  public async showWaitingAsync(source: Message): Promise<void> {
    for (const item of this.listAside(source)) {
      item.waitTurn();
      const run = this.state.replyRuns.get(item);
      await (Object.isUndefined(run) ? this.storeAsync(item.message) : run.waitTurnAsync());
    }
  }

  public async endWakeAsync(wake: ReplyWork): Promise<void> {
    this.endedWakes.add(wake);
    for (const held of this.listAside(wake.message))
      await this.standBackAsync(held);
  }

  public async standBackAsync(item: ReplyWork): Promise<void> {
    if (this.items().some(t => !Object.isNull(t.wake) && t.isStarted && this.isOpenWakeOf(t, item)))
      return;
    const { id, chatId } = item.message;
    const moved = await this.context.database.connection.runInTransactionAsync(async transaction => {
      if (!item.standsAside)
        return null;
      const place = await this.messages.findWaitingPlaceAsync(chatId, this.startedIds(), id, transaction, this.asideIds());
      const made = await this.makeRoomAsync(place, 0, transaction);
      item.standBack();
      return made;
    });
    if (Object.isNull(moved))
      return;
    this.tell(moved);
    const now = new Date().toISOString();
    const run = this.state.replyRuns.get(item);
    if (Object.isUndefined(run)) {
      item.beginTurn(item.run.startAgain(now));
      await this.storeAsync(item.message);
      return;
    }
    await run.startAgainAsync(now);
    item.beginTurn(item.run.startOnce(now));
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

  private listAside(source: Message): readonly ReplyWork[] {
    return this.items().filter(t => t.standsAside && !t.isEnded && t.message.chatId === source.chatId && t.message.teammateId === source.teammateId);
  }

  private isOpenWakeOf(wake: ReplyWork, held: ReplyWork): boolean {
    return !wake.isEnded && !this.endedWakes.has(wake) && wake.message.chatId === held.message.chatId
      && wake.message.teammateId === held.message.teammateId;
  }

  private async storeAsync(message: Message): Promise<void> {
    await this.messages.updateAsync(message);
    this.events.publish(new Event(EventName.MessageUpdated, message.toJson()));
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
