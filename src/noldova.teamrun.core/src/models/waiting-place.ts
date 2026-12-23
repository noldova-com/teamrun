/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageMove } from "./message-move.js";
import type { MessageRow } from "./message-row.js";

export class WaitingPlace {
  private readonly first: number;
  private readonly settled: readonly MessageRow[];
  private readonly waiting: readonly MessageRow[];

  public readonly chatId: string;

  public constructor(chatId: string, first: number, settled: readonly MessageRow[] = [], waiting: readonly MessageRow[] = []) {
    this.chatId = chatId;
    this.first = first;
    this.settled = settled;
    this.waiting = waiting;
  }

  public get sequence(): number {
    return this.first + this.settled.length;
  }

  public movesFor(count: number): readonly MessageMove[] {
    return [
      ...this.settled.map((t, index) => new MessageMove(t.messageId, t.sequence, this.first + index)),
      ...this.waiting.map((t, index) => new MessageMove(t.messageId, t.sequence, this.sequence + count + index))
    ].filter(t => t.from !== t.to);
  }
}
