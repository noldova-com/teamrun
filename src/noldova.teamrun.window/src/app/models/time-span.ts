/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TimeSpan {
  public readonly start: number;
  public readonly end: number;

  public constructor(start: number, end: number) {
    this.start = start;
    this.end = end;
  }

  public static coveredBy(spans: readonly TimeSpan[]): number {
    let total = 0;
    let reached = -Infinity;
    for (const { start, end } of spans.toSorted((a, b) => a.start - b.start)) {
      total += Math.max(0, end - Math.max(start, reached));
      reached = Math.max(reached, end);
    }
    return total;
  }
}
