/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import type { Message } from "@noldova/teamrun.protocol";

import { SendTakenBackException } from "../exceptions/send-taken-back.exception.js";
import type { IQueuedSend } from "../interfaces/i-queued-send.js";
import type { ISendMark } from "../interfaces/i-send-mark.js";
import type { ISendTie } from "../interfaces/i-send-tie.js";
import type { ISendUndo } from "../interfaces/i-send-undo.js";
import { Resources } from "../resources.js";
import type { ReplyStop } from "./reply-stop.js";

export class SavingSend {
  public readonly chatId: string;
  public readonly queued: IQueuedSend | null;
  public readonly isTakeable: boolean;
  public readonly mark: ISendMark | null;
  public readonly tie: ISendTie | null;
  public readonly checkedReplyId: string | null;
  public readonly sendId: string | null;
  private readonly settled: AbortController = new AbortController();
  private readonly takenBack: PromiseWithResolvers<never> = Promise.withResolvers<never>();
  private isOver: boolean = false;

  public replies: readonly Message[] = [];
  public undo: ISendUndo | null = null;
  public stop: ReplyStop | null = null;
  public isSaving: boolean = false;
  public stops: number = 0;
  public isReleased: boolean = true;
  public ended: Promise<void> = Promise.resolve();

  public constructor(chatId: string, queued: IQueuedSend | null = null, isTakeable: boolean = true, mark: ISendMark | null = null,
    tie: ISendTie | null = null, checkedReplyId: string | null = null, sendId: string | null = null) {
    this.chatId = chatId;
    this.queued = queued;
    this.isTakeable = isTakeable;
    this.mark = mark;
    this.tie = tie;
    this.checkedReplyId = checkedReplyId;
    this.sendId = sendId;
    this.takenBack.promise.catch(() => undefined);
  }

  public get isTakenBack(): boolean {
    return this.isOver;
  }

  public get isSettled(): boolean {
    return this.settled.signal.aborted;
  }

  public get hasUndo(): boolean {
    return !Object.isNull(this.undo) || !Object.isNull(this.queued);
  }

  public follow(signal: AbortSignal | undefined, takeBack: () => void): void {
    signal?.addEventListener(Resources.abortEvent, takeBack, { once: true, signal: this.settled.signal });
    if (signal?.aborted === true)
      takeBack();
  }

  public settle(): void {
    this.settled.abort();
  }

  public takeBack(): boolean {
    if (this.isOver)
      return false;
    this.isOver = true;
    this.takenBack.reject(new SendTakenBackException(this.chatId));
    return true;
  }

  public requireWanted(): void {
    if (this.isOver)
      throw new SendTakenBackException(this.chatId);
  }

  public async waitAsync<T>(saving: Promise<T>): Promise<T> {
    const stored = await Promise.race([saving, this.takenBack.promise]);
    this.requireWanted();
    return stored;
  }

  public async undoAsync(transaction: SqlTransaction): Promise<void> {
    await this.undo?.takeBackAsync(transaction);
    await this.queued?.returnAsync(transaction);
  }

  public endUndo(): void {
    this.undo?.end();
    this.queued?.endReturn();
  }
}
