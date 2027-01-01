/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { Event, EventName, type Message, MessageStatus } from "@noldova/teamrun.protocol";

import { SaveUnfinishedException } from "../../exceptions/save-unfinished.exception.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { ISendSave } from "../../interfaces/i-send-save.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import type { ReplyStop } from "../../models/reply-stop.js";
import type { SavingSend } from "../../models/saving-send.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { UnflushedTransaction } from "../unflushed-transaction.js";
import type { EngineServices } from "./engine-services.js";
import { SendUndo } from "./send-undo.js";

export class SavingSends {
  private readonly context: DatabaseContext;
  private readonly messages: IMessagesService;
  private readonly events: IEventSink;
  private readonly log: ILog | null;
  private readonly timer: ITimer;
  private readonly followReturnAsync: ((returned: Promise<void>) => Promise<void>) | null;
  private readonly sends: Set<SavingSend> = new Set();
  private readonly undoing: Map<SavingSend, Promise<void>> = new Map();
  private readonly retries: Set<Promise<boolean>> = new Set();
  private readonly closing: AbortController = new AbortController();

  public constructor(services: EngineServices, timer: ITimer, followReturnAsync: ((returned: Promise<void>) => Promise<void>) | null) {
    this.context = services.context;
    this.messages = services.messages;
    this.events = services.events;
    this.log = services.log;
    this.timer = timer;
    this.followReturnAsync = followReturnAsync;
  }

  public async followAsync<T>(send: SavingSend, signal: AbortSignal | undefined, runAsync: () => Promise<T>): Promise<T> {
    this.sends.add(send);
    try {
      send.follow(signal, () => this.takeBack(send));
      send.requireWanted();
      const running = runAsync();
      send.ended = running.then(SavingSends.ignore, SavingSends.ignore);
      return await send.waitAsync(running);
    }
    finally {
      send.settle();
      this.sends.delete(send);
    }
  }

  public async saveAsync<T>(send: SavingSend, save: ISendSave<T>): Promise<T> {
    if (send.isTakenBack)
      save.discard();
    send.requireWanted();
    const undo = new SendUndo<T>(save);
    send.undo = undo;
    send.isSaving = true;
    try {
      const stored = await send.waitAsync(this.storeAsync(send, save, undo));
      send.settle();
      return stored;
    }
    catch (error) {
      send.isSaving = false;
      send.stop = null;
      if (!send.isTakenBack && !(error instanceof SaveUnfinishedException))
        save.discard();
      throw error;
    }
  }

  public stopChat(chatId: string, stop: ReplyStop | null): boolean {
    return this.stopSends(this.listOpen().filter(t => t.chatId === chatId), stop);
  }

  public takeUnsentBack(chatId: string, sendId: string | null): void {
    this.stopSends(this.listOpen().filter(t => t.chatId === chatId && (Object.isNull(sendId) ? !Object.isNull(t.queued) : t.sendId === sendId)), null);
  }

  public stopReplies(messageIds: ReadonlySet<string>, stop: ReplyStop): readonly Message[] {
    const own = this.listOpen().filter(t => t.replies.some(u => messageIds.has(u.id)));
    this.stopSends(own, stop);
    const now = new Date().toISOString();
    return own.flatMap(t => t.replies).map(t => t.withStatus(MessageStatus.Cancelled, now));
  }

  public get openReplyIds(): ReadonlySet<string> {
    return new Set(this.listOpen().flatMap(t => t.replies).map(t => t.id));
  }

  public isReturning(waitingId: string): boolean {
    return [...this.undoing.keys()].some(t => t.queued?.waitingId === waitingId);
  }

  public canReturn(waitingId: string): boolean {
    return this.listOpen().some(t => t.queued?.waitingId === waitingId);
  }

  public async findOpenReplyAsync(chatId: string, transaction?: SqlTransaction): Promise<Message | null> {
    const takenBack = new Set([...this.undoing.keys()].flatMap(t => t.replies).map(t => t.id));
    return takenBack.size === 0 ? this.messages.findOpenReplyAsync(chatId, transaction)
      : (await this.messages.listOpenAsync(transaction)).find(t => t.chatId === chatId && !takenBack.has(t.id)) ?? null;
  }

  public async undoChatAsync(chatId: string, transaction: SqlTransaction, except: SavingSend | null = null): Promise<void> {
    for (const send of [...this.undoing.keys()].filter(t => t.chatId === chatId && t !== except))
      await send.undoAsync(transaction);
  }

  public async closeAsync(): Promise<void> {
    this.closing.abort();
    await Promise.all([...this.sends].filter(t => !Object.isNull(t.undo)).map(t => t.ended));
    await Promise.all([...this.undoing.values(), ...this.retries]);
  }

  public async returnQueuedAsync(waitingId: string): Promise<boolean> {
    for (const send of this.listOpen().filter(t => t.queued?.waitingId === waitingId))
      this.takeBack(send);
    const returning = await Promise.all([...this.undoing].filter(([t]) => t.queued?.waitingId === waitingId).map(async ([send, undone]) => {
      const stops = send.stops;
      await undone;
      return send.stops > stops;
    }));
    return returning.includes(true);
  }

  public noteAgentsStopped(): void {
    for (const send of this.undoing.keys())
      send.stops++;
  }

  public async retryAsync(saveAsync: () => Promise<void>): Promise<boolean> {
    const retry = this.saveAgainAsync(saveAsync);
    this.retries.add(retry);
    try {
      return await retry;
    }
    finally {
      this.retries.delete(retry);
    }
  }

  private listOpen(): readonly SavingSend[] {
    return [...[...this.sends].filter(t => !t.isSettled && (t.isTakeable || t.isSaving)), ...this.undoing.keys()];
  }

  private stopSends(sends: readonly SavingSend[], stop: ReplyStop | null): boolean {
    for (const send of sends) {
      send.stops++;
      if (send.isTakeable)
        this.takeBack(send);
      else
        send.stop ??= stop;
    }
    return sends.length > 0;
  }

  private takeBack(send: SavingSend): void {
    if (!send.takeBack() || !send.hasUndo)
      return;
    const undo = this.undoAsync(send);
    this.undoing.set(send, undo);
    if (!Object.isNull(send.queued))
      void this.followReturnAsync?.(undo);
  }

  private async storeAsync<T>(send: SavingSend, save: ISendSave<T>, undo: SendUndo<T>): Promise<T> {
    const stored = await this.context.database.connection.runInTransactionAsync(async transaction => {
      await this.undoChatAsync(send.chatId, transaction, send);
      await send.tie?.beforeAsync(transaction);
      const stored = await save.storeAsync(transaction);
      await send.mark?.storeAsync(transaction);
      await send.tie?.afterAsync(save.repliesOf(stored), transaction);
      save.requireAllowed();
      send.requireWanted();
      undo.keep(stored);
      send.replies = save.repliesOf(stored);
      return stored;
    });
    send.tie?.saved();
    const releaseAsync = save.releaseAsync;
    if (!Object.isNull(releaseAsync))
      await UnflushedTransaction.runAsync(this.context.database.connection, async transaction => {
        send.requireWanted();
        await releaseAsync(stored, transaction);
      }).catch((error: unknown) => {
        send.isReleased = false;
        this.log?.write(Resources.formatWaitingMessageNotSent(send.chatId, Resources.formatFailureKind(error)));
      });
    return stored;
  }

  private async undoAsync(send: SavingSend): Promise<void> {
    if (!await this.removeAsync(send))
      return;
    await send.undo?.finishAsync();
    this.undoing.delete(send);
    send.endUndo();
    this.events.publish(new Event(EventName.StateResyncRequested, null));
  }

  private async removeAsync(send: SavingSend): Promise<boolean> {
    const undoAsync = (): Promise<void> => this.context.database.connection.runInTransactionAsync(t => send.undoAsync(t));
    try {
      await undoAsync();
      return true;
    }
    catch (error) {
      this.log?.write(Resources.formatSendNotTakenBack(send.chatId, Resources.formatFailureReason(error)));
      return !(error instanceof SaveUnfinishedException) && await this.saveAgainAsync(undoAsync);
    }
  }

  private async saveAgainAsync(saveAsync: () => Promise<void>): Promise<boolean> {
    while (await this.pauseAsync())
      try {
        await saveAsync();
        return true;
      }
      catch (error) {
        if (error instanceof SaveUnfinishedException)
          return false;
      }
    return false;
  }

  private async pauseAsync(): Promise<boolean> {
    return !this.closing.signal.aborted
      && await this.timer.delayAsync(Resources.sendUndoPause, this.closing.signal).then(() => true, () => false);
  }

  private static ignore(): void {
  }
}
