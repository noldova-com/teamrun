/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

import type { ITimer } from "../../interfaces/i-timer.js";
import { Resources } from "../../resources.js";

export class OwedWakes {
  private readonly owed: Map<string, { chatId: string; waited: AbortController }> = new Map();
  private readonly timer: ITimer;
  private readonly settle: (chatId: string) => void;
  private readonly grace: number;

  public constructor(timer: ITimer, settle: (chatId: string) => void, grace: number = Resources.owedWakeGrace) {
    this.timer = timer;
    this.settle = settle;
    this.grace = grace;
  }

  public owe(message: Message): void {
    this.owed.get(message.id)?.waited.abort();
    const waited = new AbortController();
    this.owed.set(message.id, { chatId: message.chatId, waited });
    void this.timer.delayAsync(this.grace, waited.signal).then(() => this.drop(message.id), () => undefined);
  }

  public owes(messageId: string): boolean {
    return this.owed.has(messageId);
  }

  public take(chatId: string): void {
    const taken = [...this.owed].filter(t => t[1].chatId === chatId);
    for (const [id, entry] of taken) {
      entry.waited.abort();
      this.owed.delete(id);
    }
    if (taken.length > 0)
      this.settle(chatId);
  }

  private drop(messageId: string): void {
    const entry = this.owed.get(messageId);
    if (Object.isUndefined(entry))
      return;
    this.owed.delete(messageId);
    this.settle(entry.chatId);
  }

  public clear(): void {
    for (const entry of this.owed.values())
      entry.waited.abort();
    this.owed.clear();
  }
}
