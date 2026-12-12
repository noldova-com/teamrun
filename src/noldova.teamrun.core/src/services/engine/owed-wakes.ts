/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

export class OwedWakes {
  private readonly owed: Map<string, string> = new Map();
  private readonly settle: (chatId: string) => void;

  public constructor(settle: (chatId: string) => void) {
    this.settle = settle;
  }

  public owe(message: Message): void {
    this.owed.set(message.id, message.chatId);
  }

  public owes(messageId: string): boolean {
    return this.owed.has(messageId);
  }

  public take(chatId: string): void {
    const taken = [...this.owed].filter(t => t[1] === chatId);
    for (const [id] of taken)
      this.owed.delete(id);
    if (taken.length > 0)
      this.settle(chatId);
  }

  public clear(): void {
    this.owed.clear();
  }
}
