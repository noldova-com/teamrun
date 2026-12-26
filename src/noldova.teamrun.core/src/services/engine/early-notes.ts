/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { DetailKind, type Message, MessageDetail } from "@noldova/teamrun.protocol";

import type { ITimer } from "../../interfaces/i-timer.js";

export class EarlyNotes {
  private readonly saveAsync: (message: Message) => Promise<void>;
  private readonly timer: ITimer;
  private message: Message;
  private posted: Message | null = null;
  private last: Promise<unknown> = Promise.resolve();

  public constructor(message: Message, saveAsync: (message: Message) => Promise<void>, timer: ITimer) {
    this.message = message;
    this.saveAsync = saveAsync;
    this.timer = timer;
  }

  public async addAsync(text: string, payload: JsonValue): Promise<number> {
    const adding = this.postAsync(this.last, text, payload);
    this.last = adding;
    return await adding;
  }

  public async settledAsync(): Promise<Message | null> {
    await Promise.allSettled([this.last]);
    return this.posted;
  }

  private async postAsync(earlier: Promise<unknown>, text: string, payload: JsonValue): Promise<number> {
    await Promise.allSettled([earlier]);
    const sequence = this.message.details.length;
    const message = this.message.withDetail(new MessageDetail(sequence, DetailKind.Note, text, payload, new Date(this.timer.now()).toISOString()));
    await this.saveAsync(message);
    this.message = message;
    this.posted = message;
    return sequence;
  }
}
