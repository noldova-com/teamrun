/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OpeningTimes {
  private static readonly SLOWER_MILLISECONDS: number = 100;
  private static readonly SLOWER_SHARE: number = 1.25;
  private static readonly MISSED: string = "not reached";

  private readonly times: number[] = [];

  public add(milliseconds: number | null): void {
    this.times.push(milliseconds ?? Number.POSITIVE_INFINITY);
  }

  public get median(): number {
    const sorted = this.times.toSorted((a, b) => a - b);
    const middle = sorted.slice(Math.floor((sorted.length - 1) / 2), Math.floor(sorted.length / 2) + 1);
    return middle.reduce((sum, t) => sum + t, 0) / middle.length;
  }

  public get slowest(): number {
    return Math.max(...this.times);
  }

  public get isReached(): boolean {
    return Number.isFinite(this.median);
  }

  public isClearlySlowerThan(earlier: OpeningTimes): boolean {
    return this.median - earlier.median >= OpeningTimes.SLOWER_MILLISECONDS && this.median >= earlier.median * OpeningTimes.SLOWER_SHARE;
  }

  public toString(): string {
    return !this.isReached ? OpeningTimes.MISSED : `${OpeningTimes.format(this.median)} (${OpeningTimes.format(this.slowest)})`;
  }

  private static format(milliseconds: number): string {
    return milliseconds === Number.POSITIVE_INFINITY ? OpeningTimes.MISSED : `${(milliseconds / 1000).toFixed(2)} s`;
  }
}
