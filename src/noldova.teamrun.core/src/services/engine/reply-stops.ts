/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ServiceException } from "@noldova/teamrun.services";
import { type ChatIdParams, ChatStoppedReply, DetailKind, ErrorCode, Event, EventName, type Message, MessageDetail, type MessageIdParams,
  type MessageIdsParams, MessageStatus } from "@noldova/teamrun.protocol";

import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import { ReplyStop } from "../../models/reply-stop.js";
import type { ReplyWork } from "../../models/reply-work.js";
import { Resources } from "../../resources.js";
import type { EngineServices } from "./engine-services.js";
import { KeptReplies } from "./kept-replies.js";
import { ReplyOrder } from "./reply-order.js";
import type { ReplyRun } from "./reply-run.js";
import type { SavingSends } from "./saving-sends.js";
import type { TurnState } from "./turn-state.js";

export class ReplyStops {
  private readonly messages: IMessagesService;
  private readonly events: IEventSink;
  private readonly log: ILog | null;
  private readonly state: TurnState;
  private readonly completions: Map<string, Promise<void>>;
  private readonly followed: ReadonlyMap<ReplyWork, Promise<ReplyRun>>;
  private readonly savingSends: SavingSends;
  private readonly stopping: Map<ReplyWork, Promise<void>> = new Map();
  private readonly listedByStop: WeakSet<ReplyWork> = new WeakSet();
  private readonly requireMessageAsync: IEngineCallbacks["requireMessageAsync"];
  private readonly keptReplies: KeptReplies;

  public constructor(services: EngineServices, state: TurnState, callbacks: IEngineCallbacks, completions: Map<string, Promise<void>>,
    followed: ReadonlyMap<ReplyWork, Promise<ReplyRun>>, savingSends: SavingSends, keptReplies: KeptReplies) {
    this.messages = services.messages;
    this.events = services.events;
    this.log = services.log;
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

  public async cancelChatAsync(params: ChatIdParams, teammateName: string | null = null): Promise<readonly ChatStoppedReply[]> {
    const stop = new ReplyStop(teammateName);
    const isReached = this.savingSends.stopChat(params.chatId, stop);
    const [key, group] = [...this.state.groups].find(t => t[1][0]?.message.chatId === params.chatId) ?? [String.empty, undefined];
    const completion = this.completions.get(key);
    const kept = [...new Set([...this.state.kept, ...this.state.unsaved.keys(), ...group ?? []])]
      .filter(t => t.message.chatId === params.chatId && (t.run.hasHelpers || this.state.unsaved.has(t)));
    if (Object.isUndefined(group) || Object.isUndefined(completion)) {
      if (kept.length === 0 && isReached)
        return [];
      if (kept.length === 0)
        throw new ServiceException(ErrorCode.Conflict, Resources.noReplyInProgress, [params.chatId]);
      await Promise.all(kept.map(t => this.stopAsync(t)));
      return this.readStoppedAsync(kept, true);
    }

    const open = group.filter(t => !t.isEnded && !t.run.isCancelled);
    const known = new Set(group);
    for (const item of open)
      item.run.noteStopper(stop);
    const helped = Promise.all(kept.map(t => this.stopHelpersAsync(t)));
    await Promise.all(group.filter(t => !kept.includes(t)).map(t => this.stopAsync(t)));
    const taken = await helped;
    await completion;
    const listed = [...open, ...group.filter(t => !known.has(t))].filter(t => !this.listedByStop.has(t));
    for (const item of listed)
      this.listedByStop.add(item);
    const cancelled = (await this.readStoppedAsync(listed, false)).filter(t => t.reply.status === MessageStatus.Cancelled);
    return [...cancelled, ...await this.readStoppedAsync(kept.filter((_, index) => taken[index]), true)];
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

  public async stopForSendAsync(group: readonly ReplyWork[], follow: (work: Promise<void>) => void): Promise<void> {
    const kept = group.filter(t => t.run.isKept || this.state.unsaved.has(t));
    for (const item of kept)
      follow(this.stopHelpersAsync(item).then(() => undefined));
    await Promise.all(group.filter(t => !kept.includes(t) && ReplyOrder.staysNext(t)).map(t => this.stopAsync(t)));
  }

  public async stopAsync(item: ReplyWork): Promise<void> {
    if (item.run.isKept) {
      await item.run.cancelAfterTurn();
      return;
    }
    const repair = this.state.unsaved.get(item);
    if (!Object.isUndefined(repair)) {
      await repair();
      return;
    }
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

  private readStoppedAsync(items: readonly ReplyWork[], helpersOnly: boolean): Promise<readonly ChatStoppedReply[]> {
    return Promise.all(items.map(async t => new ChatStoppedReply(await this.requireMessageAsync(t.message.id), helpersOnly)));
  }

  private async stopHelpersAsync(item: ReplyWork): Promise<boolean> {
    try {
      await this.stopAsync(item);
      return true;
    }
    catch (error) {
      this.log?.write(Resources.formatAgentNotStopped(Resources.formatFailureKind(error)));
      return false;
    }
  }

  private isWorking(item: ReplyWork): boolean {
    const run = this.state.replyRuns.get(item);
    return item.run.isHeld || !item.run.signal.aborted && (Object.isUndefined(run) || run.isTurnOpen);
  }

  private async waitForEndAsync(item: ReplyWork): Promise<void> {
    const followed = this.followed.get(item);
    await (Object.isUndefined(followed) ? item.ended : Promise.race([item.ended, Promise.allSettled([followed])]));
  }

  private async cancelAfterTurnAsync(messageId: string): Promise<Message> {
    const run = this.state.runs.get(messageId);
    const stopAsync = run?.isOpen === true ? (): Promise<void> => run.cancelAfterTurn()
      : [...this.state.unsaved].find(([t]) => t.message.id === messageId)?.[1];
    if (Object.isUndefined(stopAsync)) {
      await this.requireMessageAsync(messageId);
      throw new ServiceException(ErrorCode.Conflict, Resources.formatMessageNotOpen(messageId), [messageId]);
    }
    await stopAsync();
    return this.requireMessageAsync(messageId);
  }
}
