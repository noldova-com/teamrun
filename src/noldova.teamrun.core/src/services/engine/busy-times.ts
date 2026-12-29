/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { ITimer } from "../../interfaces/i-timer.js";
import { BusyTime } from "../../models/busy-time.js";
import { Resources } from "../../resources.js";

export class BusyTimes {
  private readonly timer: ITimer;
  private readonly running: Map<string, Set<object>> = new Map();
  private readonly times: Map<string, readonly BusyTime[]> = new Map();

  public constructor(timer: ITimer) {
    this.timer = timer;
  }

  public begin(chatId: string, teammateId: string | null, turn: object): void {
    const key = BusyTimes.keyOf(chatId, teammateId);
    const turns = this.running.get(key) ?? new Set();
    if (turns.size === 0)
      this.times.set(key, [...this.timesOf(key), new BusyTime(this.timer.now())]);
    this.running.set(key, turns.add(turn));
  }

  public end(chatId: string, teammateId: string | null, turn: object): void {
    const key = BusyTimes.keyOf(chatId, teammateId);
    const turns = this.running.get(key);
    if (turns?.delete(turn) !== true || turns.size > 0)
      return;
    this.running.delete(key);
    const now = this.timer.now();
    const earliest = this.idleSince(chatId, teammateId, now);
    this.times.set(key, this.timesOf(key).filter(t => (t.to ?? now) >= earliest).map(t => t.endedBy(now)));
  }

  public idleSince(chatId: string, teammateId: string | null, now: number): number {
    let since = now;
    let left = Resources.reminderRunGrace;
    for (const { from, to } of this.timesOf(BusyTimes.keyOf(chatId, teammateId)).toReversed()) {
      const idle = Math.max(0, since - (to ?? now));
      if (idle >= left)
        break;
      left -= idle;
      since = Math.min(since, from);
    }
    return since - left;
  }

  private timesOf(key: string): readonly BusyTime[] {
    return this.times.get(key) ?? [];
  }

  private static keyOf(chatId: string, teammateId: string | null): string {
    return `${chatId} ${String(teammateId)}`;
  }
}
