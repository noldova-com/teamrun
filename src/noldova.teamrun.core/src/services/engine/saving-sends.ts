/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Event, EventName, type Message, MessageStatus } from "@noldova/teamrun.protocol";

import { SaveUnfinishedException } from "../../exceptions/save-unfinished.exception.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { ISendSave } from "../../interfaces/i-send-save.js";
import { SavingSend } from "../../models/saving-send.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class SavingSends {
  private readonly context: DatabaseContext;
  private readonly events: IEventSink;
  private readonly log: ILog | null;
  private readonly sends: Set<SavingSend> = new Set();

  public constructor(context: DatabaseContext, events: IEventSink, log: ILog | null) {
    this.context = context;
    this.events = events;
    this.log = log;
  }

  public async saveAsync<T>(save: ISendSave<T>): Promise<T> {
    const kept: T[] = [];
    const send = new SavingSend(save.chatId, () => void this.undoAsync(save, kept, saving));
    const saving = this.context.database.connection.runInTransactionAsync(async transaction => {
      const stored = await save.storeAsync(transaction);
      send.requireWanted();
      kept.push(stored);
      send.replies = save.repliesOf(stored);
      return stored;
    });
    const settled = new AbortController();
    if (save.isFromPerson) {
      this.sends.add(send);
      save.signal?.addEventListener(Resources.abortEvent, () => send.takeBack(), { once: true, signal: settled.signal });
    }
    try {
      return await send.waitAsync(saving);
    }
    catch (error) {
      if (!send.isTakenBack && !(error instanceof SaveUnfinishedException))
        save.discard();
      throw error;
    }
    finally {
      settled.abort();
      this.sends.delete(send);
    }
  }

  public takeBack(chatId: string): boolean {
    const own = [...this.sends].filter(t => t.chatId === chatId);
    for (const send of own)
      send.takeBack();
    return own.length > 0;
  }

  public takeBackReplies(messageIds: ReadonlySet<string>): readonly Message[] {
    const own = [...this.sends].filter(t => t.replies.some(u => messageIds.has(u.id)));
    for (const send of own)
      send.takeBack();
    const now = new Date().toISOString();
    return own.flatMap(t => t.replies).map(t => t.withStatus(MessageStatus.Cancelled, now));
  }

  private async undoAsync<T>(save: ISendSave<T>, kept: readonly T[], saving: Promise<T>): Promise<void> {
    const undoAsync = (): Promise<void> => this.context.database.connection.runInTransactionAsync(async transaction => {
      for (const stored of kept)
        await save.takeBackAsync(stored, transaction);
    });
    try {
      await undoAsync().catch(async () => {
        await Promise.allSettled([saving]);
        await undoAsync();
      });
      await save.finishTakeBackAsync();
      this.events.publish(new Event(EventName.StateResyncRequested, null));
    }
    catch (error) {
      this.log?.write(Resources.formatSendNotTakenBack(save.chatId, Resources.formatFailureReason(error)));
    }
  }
}
