/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

import { OwedWake } from "../../models/owed-wake.js";

export class OwedWakes {
  private owed: readonly OwedWake[] = [];
  private readonly settle: (chatId: string) => void;

  public constructor(settle: (chatId: string) => void) {
    this.settle = settle;
  }

  public owe(message: Message, taskId: string | null): void {
    this.owed = [...this.owed, new OwedWake(message.id, message.chatId, taskId)];
  }

  public owes(messageId: string): boolean {
    return this.owed.some(t => t.messageId === messageId);
  }

  public owesChat(chatId: string): boolean {
    return this.owed.some(t => t.chatId === chatId);
  }

  public ownersOf(chatId: string, taskId: string | null): readonly string[] {
    return [...new Set(this.coveredBy(chatId, taskId).map(t => t.messageId))];
  }

  public take(chatId: string, taskId: string | null): void {
    this.release(chatId, this.coveredBy(chatId, taskId));
  }

  public drop(chatId: string, taskId: string | null): void {
    this.release(chatId, this.owed.filter(t => t.chatId === chatId && (Object.isNull(taskId) || t.taskId === taskId)));
  }

  public clear(): void {
    this.owed = [];
  }

  private release(chatId: string, taken: readonly OwedWake[]): void {
    if (taken.length === 0)
      return;
    this.owed = this.owed.filter(t => !taken.includes(t));
    this.settle(chatId);
  }

  private coveredBy(chatId: string, taskId: string | null): readonly OwedWake[] {
    const matched = this.matching(chatId, taskId);
    return matched.length > 0 ? matched : this.owed.filter(t => t.chatId === chatId);
  }

  private matching(chatId: string, taskId: string | null): readonly OwedWake[] {
    return this.owed.filter(t => t.chatId === chatId && (Object.isNull(taskId) || Object.isNull(t.taskId) || t.taskId === taskId));
  }
}
