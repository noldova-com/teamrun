/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ServiceException } from "@noldova/teamrun.services";
import { type ChatIdParams, DetailKind, ErrorCode, Event, EventName, type Message, MessageDetail, type MessageIdParams,
  type MessageIdsParams, MessageStatus } from "@noldova/teamrun.protocol";

import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import { ReplyStop } from "../../models/reply-stop.js";
import type { ReplyWork } from "../../models/reply-work.js";
import { Resources } from "../../resources.js";
import type { EngineServices } from "./engine-services.js";
import { KeptReplies } from "./kept-replies.js";
import type { SavingSends } from "./saving-sends.js";
import type { TurnState } from "./turn-state.js";

export class ReplyStops {
  private readonly messages: IMessagesService;
  private readonly events: IEventSink;
  private readonly state: TurnState;
  private readonly completions: Map<string, Promise<void>>;
  private readonly followed: ReadonlyMap<ReplyWork, Promise<void>>;
  private readonly savingSends: SavingSends;
  private readonly stopping: Map<ReplyWork, Promise<void>> = new Map();
  private readonly listedByStop: WeakSet<ReplyWork> = new WeakSet();
  private readonly requireMessageAsync: IEngineCallbacks["requireMessageAsync"];
  private readonly keptReplies: KeptReplies;

  public constructor(services: EngineServices, state: TurnState, callbacks: IEngineCallbacks, completions: Map<string, Promise<void>>,
    followed: ReadonlyMap<ReplyWork, Promise<void>>, savingSends: SavingSends, keptReplies: KeptReplies) {
    this.messages = services.messages;
    this.events = services.events;
    this.state = state;
    this.completions = completions;
    this.followed = followed;
    this.savingSends = savingSends;
    this.keptReplies = keptReplies;
    this.requireMessageAsync = callbacks.requireMessageAsync;
  }

  public async cancelAsync(params: MessageIdParams): Promise<Message> {
    const unsent = this.savingSends.stopReplies(new Set([params.messageId]), new ReplyStop()).find(t => t.id === params.messageId);
    if (!Object.isUndefined(unsent))
      return unsent;
    const [key, group] = [...this.state.groups].find(t => t[1].some(work => work.message.id === params.messageId)) ?? [String.empty, []];
    const item = group.find(t => t.message.id === params.messageId);
    const completion = this.completions.get(key);
    if (Object.isUndefined(item) || Object.isUndefined(completion) || item.isEnded)
      return this.cancelAfterTurnAsync(params.messageId);

    item.run.noteStopper(new ReplyStop());
    await this.stopAsync(item);
    await item.ended;
    if (group.every(t => t.isEnded))
      await completion;
    return this.requireMessageAsync(params.messageId);
  }

  public async cancelChatAsync(params: ChatIdParams, teammateName: string | null = null): Promise<readonly Message[]> {
    const stop = new ReplyStop(teammateName);
    const isReached = this.savingSends.stopChat(params.chatId, stop);
    const [key, group] = [...this.state.groups].find(t => t[1][0]?.message.chatId === params.chatId) ?? [String.empty, undefined];
    const completion = this.completions.get(key);
    if (isReached && Object.isUndefined(group))
      return [];
    if (Object.isUndefined(group) || Object.isUndefined(completion))
      throw new ServiceException(ErrorCode.Conflict, Resources.formatNoReplyInProgress(params.chatId), [params.chatId]);

    const open = group.filter(t => !t.isEnded && !t.run.isCancelled);
    const known = new Set(group);
    for (const item of open)
      item.run.noteStopper(stop);
    await Promise.all(group.map(t => this.stopAsync(t)));
    await completion;
    const listed = [...open, ...group.filter(t => !known.has(t))].filter(t => !this.listedByStop.has(t));
    for (const item of listed)
      this.listedByStop.add(item);
    return (await Promise.all(listed.map(t => this.requireMessageAsync(t.message.id)))).filter(t => t.status === MessageStatus.Cancelled);
  }

  public async stopRunningAsync(params: MessageIdsParams): Promise<readonly Message[]> {
    const ids = new Set(params.messageIds);
    const stop = new ReplyStop();
    const unsent = this.savingSends.stopReplies(ids, stop);
    const running = [...this.state.groups.values()].flat()
      .filter(t => ids.has(t.message.id) && t.isStarted && !t.isEnded && (t.run.isCancelled || this.isWorking(t)));
    for (const item of running)
      item.run.noteStopper(stop);
    await Promise.all(running.filter(t => !t.run.isCancelled).map(t => this.stopAsync(t)));
    await Promise.all(running.map(t => this.waitForEndAsync(t)));
    return [...unsent, ...await Promise.all(running.map(t => this.requireMessageAsync(t.message.id)))];
  }

  public async stopAsync(item: ReplyWork): Promise<void> {
    item.run.cancel();
    item.wake?.cancel();
    if (item.isStarted || item.isEnded)
      return;
    const stopping = this.stopping.get(item) ?? this.cancelPendingAsync(item);
    this.stopping.set(item, stopping);
    await stopping;
  }

  public async endForUpdateAsync(reply: Message): Promise<void> {
    const now = new Date().toISOString();
    const ended = reply.withDetail(new MessageDetail(reply.details.length, DetailKind.Note, Resources.replyInterruptedByUpdate, null, now))
      .withStatus(MessageStatus.Interrupted, now);
    await this.messages.updateAsync(ended);
    this.events.publish(new Event(EventName.MessageUpdated, ended.toJson()));
  }

  public async interruptUnstartedAsync(reply: Message): Promise<void> {
    const now = new Date().toISOString();
    const interrupted = reply.withDetail(new MessageDetail(reply.details.length, DetailKind.Note, Resources.replyInterruptedByStop, null, now))
      .withStatus(MessageStatus.Interrupted, now);
    await this.messages.updateAsync(interrupted);
    this.events.publish(new Event(EventName.MessageCreated, interrupted.toJson()));
  }

  public async cancelPendingAsync(item: ReplyWork): Promise<void> {
    try {
      if (item.run.isStoppedByUpdate) {
        if (KeptReplies.canKeep(item))
          await this.keptReplies.keepAsync([item]);
        else
          await this.endForUpdateAsync(item.message);
        item.end();
        return;
      }
      const now = new Date().toISOString();
      const missed = item.run.missedNote;
      const cancelled = Object.isNull(missed) ? item.message.withStatus(MessageStatus.Cancelled, now)
        : item.message.withDetail(new MessageDetail(item.message.details.length, DetailKind.Note, missed, null, now)).withStatus(MessageStatus.Interrupted, now);
      await this.messages.updateAsync(cancelled);
      this.events.publish(new Event(EventName.MessageUpdated, cancelled.toJson()));
      item.end();
    }
    finally {
      this.stopping.delete(item);
    }
  }

  private isWorking(item: ReplyWork): boolean {
    const run = this.state.replyRuns.get(item);
    return !item.run.signal.aborted && (Object.isUndefined(run) || run.isTurnOpen);
  }

  private async waitForEndAsync(item: ReplyWork): Promise<void> {
    const followed = this.followed.get(item);
    await (Object.isUndefined(followed) ? item.ended : Promise.race([item.ended, Promise.allSettled([followed])]));
  }

  private async cancelAfterTurnAsync(messageId: string): Promise<Message> {
    const run = this.state.runs.get(messageId);
    if (Object.isUndefined(run) || !run.isOpen) {
      await this.requireMessageAsync(messageId);
      throw new ServiceException(ErrorCode.Conflict, Resources.formatMessageNotOpen(messageId), [messageId]);
    }
    await run.cancelAfterTurn();
    return this.requireMessageAsync(messageId);
  }
}
