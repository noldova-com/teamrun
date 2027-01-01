/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { HandoverRange } from "./handover-range.js";

export class LeftOutTurns {
  private readonly sequencesOf: ReadonlyMap<number, readonly number[]>;
  private readonly before: ReadonlyMap<number, number>;
  private readonly after: ReadonlyMap<number, number>;
  public readonly ranges: readonly HandoverRange[];

  private constructor(sequencesOf: ReadonlyMap<number, readonly number[]>, before: ReadonlyMap<number, number>, after: ReadonlyMap<number, number>,
    ranges: readonly HandoverRange[]) {
    this.sequencesOf = sequencesOf;
    this.before = before;
    this.after = after;
    this.ranges = ranges;
  }

  public static all(turns: ReadonlyMap<number, number>): LeftOutTurns {
    const sequencesOf = new Map<number, number[]>();
    const before = new Map<number, number>();
    const after = new Map<number, number>();
    let from: number | null = null;
    let to = 0;
    for (const [sequence, index] of turns) {
      const own = sequencesOf.get(index) ?? [];
      own.push(sequence);
      sequencesOf.set(index, own);
      if (Object.isNull(from))
        from = sequence;
      else {
        before.set(sequence, to);
        after.set(to, sequence);
      }
      to = sequence;
    }
    return new LeftOutTurns(sequencesOf, before, after, Object.isNull(from) ? [] : [new HandoverRange(from, to)]);
  }

  public without(index: number): LeftOutTurns {
    let ranges = this.ranges;
    for (const sequence of this.sequencesOf.get(index) ?? [])
      ranges = ranges.flatMap(t => sequence < t.from || sequence > t.to ? [t]
        : [new HandoverRange(t.from, this.before.get(sequence) ?? Number.NEGATIVE_INFINITY),
          new HandoverRange(this.after.get(sequence) ?? Number.POSITIVE_INFINITY, t.to)].filter(u => u.from <= u.to));
    return new LeftOutTurns(this.sequencesOf, this.before, this.after, ranges);
  }
}
