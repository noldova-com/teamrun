/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import { ChatMemberParams, DetailKind, Event, EventName, MentionResolver, type Message, MessageDetail, MessageStatus, TeammateMention } from "@noldova/teamrun.protocol";

import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import { HandOffResult } from "../../models/hand-off-result.js";
import type { ReplyWork } from "../../models/reply-work.js";
import { UnstartedTeammate } from "../../models/unstarted-teammate.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { EngineServices } from "./engine-services.js";
import { ReplySenders } from "./reply-senders.js";
import type { TeammateReplies } from "./teammate-replies.js";
import type { TurnState } from "./turn-state.js";
import { UnreachedLines } from "./unreached-lines.js";

export class TeammateHandOffs {
  private readonly context: DatabaseContext;
  private readonly messages: IMessagesService;
  private readonly chats: IChatsService;
  private readonly teammates: ITeammatesService;
  private readonly events: IEventSink;
  private readonly state: TurnState;
  private readonly teammateReplies: TeammateReplies;
  private readonly unreachedLines: UnreachedLines;
  private readonly senders: ReplySenders;
  private readonly readHopLimit: () => number;
  private readonly readTurnLimit: () => number;
  private readonly isOnItsWay: (item: ReplyWork) => boolean;

  public constructor(services: EngineServices, state: TurnState, teammateReplies: TeammateReplies, unreachedLines: UnreachedLines, readHopLimit: () => number,
    readTurnLimit: () => number, isOnItsWay: (item: ReplyWork) => boolean) {
    this.context = services.context;
    this.messages = services.messages;
    this.chats = services.chats;
    this.teammates = services.teammates;
    this.events = services.events;
    this.state = state;
    this.teammateReplies = teammateReplies;
    this.unreachedLines = unreachedLines;
    this.senders = new ReplySenders(services.messages);
    this.readHopLimit = readHopLimit;
    this.readTurnLimit = readTurnLimit;
    this.isOnItsWay = isOnItsWay;
  }

  public async handOffAsync(item: ReplyWork, work: ReplyWork[]): Promise<void> {
    const waiting: ReplyWork[] = [];
    try {
      const handed = await this.saveAsync(item, work, waiting);
      if (!Object.isNull(handed))
        this.follow(item, work, waiting, handed);
    }
    finally {
      for (const open of waiting)
        open.endHandOff();
      this.state.noteReplies(item.message.chatId);
    }
  }

  private async saveAsync(item: ReplyWork, work: ReplyWork[], waiting: ReplyWork[]): Promise<HandOffResult | null> {
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      const found = await this.messages.findAsync(item.message.id, transaction);
      if (Object.isNull(found))
        return null;
      const finished = item.run.isStoppedAfterTurn && item.run.isStoppedByPerson && found.status === MessageStatus.Completed
        ? found.withStatus(MessageStatus.Cancelled, new Date().toISOString()) : found;
      const handed = await this.handOffOfAsync(item, work, waiting, finished, transaction);
      if (!Object.isNull(handed) || finished === found)
        return handed;
      await this.messages.updateAsync(finished, transaction);
      return new HandOffResult(finished, [], false);
    });
  }

  private follow(item: ReplyWork, work: ReplyWork[], waiting: readonly ReplyWork[], handed: HandOffResult): void {
    const { stored, pending, joined } = handed;
    for (const open of waiting)
      open.join(stored, item.hop + 1, item.turns + 1);
    for (const next of pending) {
      work.push(next);
      this.state.follow(next);
      item.run.passStopTo(next.run);
    }
    this.events.publish(new Event(EventName.MessageUpdated, stored.toJson()));
    for (const next of pending)
      this.events.publish(new Event(EventName.MessageCreated, next.message.toJson()));
    if (joined)
      this.events.publish(new Event(EventName.StateInvalidated, null));
  }

  private async handOffOfAsync(item: ReplyWork, work: ReplyWork[], waiting: ReplyWork[], finished: Message, transaction: SqlTransaction)
    : Promise<HandOffResult | null> {
    const halted = item.run.isStoppedByPerson;
    if (finished.status !== MessageStatus.Completed && !halted)
      return null;
    const text = finished.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join(Resources.lineSeparator);
    const teammates = await this.teammates.listAsync(transaction);
    const available = teammates.map(t => new TeammateMention(t.id, t.name));
    const mentions = MentionResolver.resolveTeammateText(text, available);
    if (mentions.length === 0)
      return null;
    const addressed = MentionResolver.resolveAddressed(text, available);
    const senders = await this.senders.findAsync(item, finished, addressed, transaction);
    if (Object.isNull(finished.teammateId)) {
      if (!halted)
        await this.unreachedLines.tellAsync(item, finished, addressed, senders, [], transaction);
      return null;
    }
    const skipped = new Set([finished.teammateId, ...senders.map(t => t.teammateId), ...item.sentTo, ...UnreachedLines.toldOf(item.trigger)]);
    const isOwned = !Object.isNull((await this.chats.findAsync(finished.chatId, transaction))?.organizationChat ?? null);
    const others = (isOwned ? [] : addressed).filter(t => !skipped.has(t.teammateId))
      .flatMap(t => teammates.filter(u => u.id === t.teammateId));
    const limit = this.readHopLimit();
    const turnLimit = this.readTurnLimit();
    const stopped = others.length > 0 && (halted || item.hop >= limit || item.turns >= turnLimit);
    const now = new Date().toISOString();
    const note = halted ? Resources.formatHandOffStopped(others.map(t => t.name))
      : item.hop >= limit ? Resources.formatChainStopped(limit) : Resources.formatChainTurnsStopped(turnLimit);
    const stored = stopped
      ? finished.withMentions(mentions).withDetail(new MessageDetail(finished.details.length, DetailKind.Note, note, { source: Resources.handOffSource }, now))
      : finished.withMentions(mentions);
    const sequence = await this.messages.nextSequenceAsync(finished.chatId, transaction);
    const pending: ReplyWork[] = [];
    const unstarted: UnstartedTeammate[] = [];
    for (const teammate of stopped ? [] : others) {
      const open = work.find(t => t.message.teammateId === teammate.id && !t.isStarted && !t.isEnded && Object.isNull(t.wake)
        && !this.isOnItsWay(t));
      if (!Object.isUndefined(open)) {
        open.expectHandOff();
        waiting.push(open);
        continue;
      }
      const next = await this.teammateReplies.prepareTeammateReplyAsync(teammate, stored, sequence + pending.length, now, item.hop + 1,
        item.turns + 1, item.chain, null, transaction);
      if (Object.isNull(next))
        unstarted.push(new UnstartedTeammate(teammate.name, await this.teammateReplies.refusalOfAsync(teammate, finished.chatId, transaction)));
      else
        pending.push(next);
    }
    const told = unstarted.length === 0 ? stored
      : stored.withDetail(new MessageDetail(stored.details.length, DetailKind.Note, Resources.formatHandOffUnstarted(unstarted), { source: Resources.handOffSource }, now));
    let joined = false;
    for (const teammate of stopped ? [] : others) {
      const member = new ChatMemberParams(finished.chatId, teammate.id);
      if (Object.isNull(await this.chats.findMemberAsync(member, transaction))) {
        await this.chats.addMemberAsync(member, transaction);
        joined = true;
      }
    }
    await this.messages.updateAsync(told, transaction);
    for (const next of pending)
      await this.messages.insertAsync(next.message, transaction);
    if (!halted)
      await this.unreachedLines.tellAsync(item, told, addressed, senders, unstarted, transaction);
    return new HandOffResult(told, pending, joined);
  }
}
