/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

export class PageRead {
  private readonly conversationId: string;
  private readonly overtakenIds: Set<string> = new Set();
  private end: number = Number.POSITIVE_INFINITY;

  public constructor(conversationId: string) {
    this.conversationId = conversationId;
  }

  public removeFrom(conversationId: string, sequence: number): void {
    if (conversationId === this.conversationId)
      this.end = Math.min(this.end, sequence);
  }

  public overtake(messages: readonly Message[]): void {
    for (const message of messages)
      this.overtakenIds.add(message.id);
  }

  public remainingOf(messages: readonly Message[]): readonly Message[] {
    return messages.filter(t => t.sequence < this.end && !this.overtakenIds.has(t.id));
  }
}
