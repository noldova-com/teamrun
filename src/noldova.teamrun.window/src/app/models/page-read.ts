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
  private end: number = Number.POSITIVE_INFINITY;

  public constructor(conversationId: string) {
    this.conversationId = conversationId;
  }

  public removeFrom(conversationId: string, sequence: number): void {
    if (conversationId === this.conversationId)
      this.end = Math.min(this.end, sequence);
  }

  public remainingOf(messages: readonly Message[]): readonly Message[] {
    return messages.filter(t => t.sequence < this.end);
  }
}
