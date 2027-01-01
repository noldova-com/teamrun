/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LongestHold {
  private last: number = LongestHold.readThreadTime();
  private longest: number = 0;
  private isEnded: boolean = false;

  public constructor() {
    this.look();
  }

  public end(): number {
    this.note();
    this.isEnded = true;
    return Math.round(this.longest);
  }

  private look(): void {
    this.note();
    if (!this.isEnded)
      setImmediate(() => this.look());
  }

  private note(): void {
    const now = LongestHold.readThreadTime();
    this.longest = Math.max(this.longest, now - this.last);
    this.last = now;
  }

  private static readThreadTime(): number {
    const { user, system } = process.threadCpuUsage();
    return (user + system) / 1_000;
  }
}
