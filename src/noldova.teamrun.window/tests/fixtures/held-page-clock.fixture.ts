/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PageTime } from "./page-time.fixture";

export class HeldPageClock {
  private static readonly INTERVAL: number = 1;
  private static readonly LONGEST_COUNTED: number = 20;
  private static readonly SHORTEST_HOLD: number = 50;
  private static readonly LAST_FRAMES: number = 2;

  public readonly stop: () => void;
  private readonly page: PageTime;
  private last: number;
  private counted: number = 0;
  private held: number = 0;
  private isFrameAsked: boolean = false;
  private isDrawn: boolean = false;
  private checks: number = 0;

  public constructor(page: PageTime = PageTime.shared) {
    this.page = page;
    this.last = page.now();
    this.stop = page.repeat(() => this.tick(), HeldPageClock.INTERVAL);
  }

  public run<T>(check: () => T): T {
    this.tick();
    this.checks++;
    try {
      return check();
    }
    finally {
      this.counted += this.takeGap();
    }
  }

  public hasPassed(duration: number): boolean {
    this.tick();
    if (this.checks < 2 || this.counted < duration)
      return false;
    if (!this.isFrameAsked) {
      this.isFrameAsked = true;
      this.draw(HeldPageClock.LAST_FRAMES);
    }
    return this.isDrawn;
  }

  public explain(error: unknown): unknown {
    this.tick();
    if (this.held === 0 || !(error instanceof Error))
      return error;
    const message = `${error.message}\nThe page was held for ${Math.round(this.held)} ms of this wait.`;
    if (error instanceof DOMException)
      return new Error(message, { cause: error });
    error.message = message;
    return error;
  }

  private tick(): void {
    const gap = this.takeGap();
    this.counted += Math.min(gap, HeldPageClock.LONGEST_COUNTED);
    if (gap > HeldPageClock.SHORTEST_HOLD)
      this.held += gap;
  }

  private draw(frames: number): void {
    this.page.onFrame(() => this.page.onTurn(() => {
      if (frames > 1)
        this.draw(frames - 1);
      else
        this.isDrawn = true;
    }));
  }

  private takeGap(): number {
    const now = this.page.now();
    const gap = now - this.last;
    this.last = now;
    return gap;
  }
}
