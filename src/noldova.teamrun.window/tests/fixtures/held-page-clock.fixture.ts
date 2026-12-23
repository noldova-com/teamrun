/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class HeldPageClock {
  private static readonly INTERVAL: number = 1;
  private static readonly LONGEST_COUNTED: number = 20;
  private static readonly SHORTEST_HOLD: number = 50;
  private static readonly now: () => number = performance.now.bind(performance);
  private static readonly onFrame: (run: () => void) => number = window.requestAnimationFrame.bind(window);
  private static readonly onTurn: (run: () => void) => number = window.setTimeout.bind(window);
  private static readonly repeat: (run: () => void, interval: number) => number = window.setInterval.bind(window);
  private static readonly end: (timer: number) => void = window.clearInterval.bind(window);

  private readonly timer: number = HeldPageClock.repeat(() => this.tick(), HeldPageClock.INTERVAL);
  private last: number = HeldPageClock.now();
  private counted: number = 0;
  private held: number = 0;
  private holds: number = 0;
  private drawnHolds: number = 0;

  public hasPassed(duration: number): boolean {
    this.tick();
    return this.counted >= duration && this.drawnHolds === this.holds;
  }

  public explain(error: unknown): void {
    this.tick();
    if (this.held > 0 && error instanceof Error)
      error.message += `\nThe page was held for ${Math.round(this.held)} ms of this wait.`;
  }

  public stop(): void {
    HeldPageClock.end(this.timer);
  }

  private tick(): void {
    const now = HeldPageClock.now();
    const gap = now - this.last;
    this.last = now;
    this.counted += Math.min(gap, HeldPageClock.LONGEST_COUNTED);
    if (gap <= HeldPageClock.SHORTEST_HOLD)
      return;
    this.held += gap;
    const hold = ++this.holds;
    HeldPageClock.onFrame(() => HeldPageClock.onTurn(() => this.drawnHolds = hold));
  }
}
