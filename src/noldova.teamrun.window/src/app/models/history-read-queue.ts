/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources";
import { HistoryReadTurn } from "./history-read-turn";

export class HistoryReadQueue {
  private readonly running: Set<HistoryReadTurn> = new Set();
  private waiting: readonly HistoryReadTurn[] = [];
  private isPicking: boolean = false;

  public async runAsync<T>(start: number, abort: AbortSignal, read: () => Promise<T>, isAsked: () => boolean = () => false): Promise<T> {
    const turn = new HistoryReadTurn(start, abort, isAsked);
    const now = (): number => performance.timeOrigin + performance.now();
    const log = { start, asked: now(), taken: 0, ended: 0, aborted: 0 };
    const all = globalThis as unknown as { readLog?: object[] };
    (all.readLog ??= []).push(log);
    abort.addEventListener("abort", () => { log.aborted = now(); }, { once: true });
    this.waiting = [...this.waiting, turn];
    abort.addEventListener("abort", () => this.leave(turn), { once: true });
    this.schedule();
    const isTaken = await turn.taken;
    log.taken = isTaken ? now() : -1;
    const patience = setTimeout(() => this.leave(turn), Resources.historyReadPatienceMilliseconds);
    try {
      abort.throwIfAborted();
      return await read();
    }
    finally {
      log.ended = now();
      clearTimeout(patience);
      if (isTaken)
        this.leave(turn);
    }
  }

  private leave(turn: HistoryReadTurn): void {
    this.running.delete(turn);
    this.schedule();
  }

  private schedule(): void {
    if (this.isPicking)
      return;
    this.isPicking = true;
    queueMicrotask(() => {
      this.isPicking = false;
      this.pick();
    });
  }

  private pick(): void {
    for (const turn of this.waiting.filter(t => t.abort.aborted))
      turn.give(false);
    const waiting = this.waiting.filter(t => !t.abort.aborted).toSorted((a, b) => a.start - b.start);
    while (this.running.size < Resources.historyReadsAtOnce && waiting.length > 0)
      for (const chosen of waiting.splice(HistoryReadQueue.nextIn(waiting), 1)) {
        this.running.add(chosen);
        chosen.give(true);
      }
    this.waiting = waiting;
  }

  private static nextIn(waiting: readonly HistoryReadTurn[]): number {
    const asked = waiting.findIndex(t => t.isAsked());
    return asked >= 0 ? asked : Math.floor(waiting.length / 2);
  }
}
