/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { HandoverRange } from "./handover-range.js";
import type { HandoverTurn } from "./handover-turn.js";
import { LeftOutTurns } from "./left-out-turns.js";

export class HandoverOrder {
  private readonly turns: ReadonlyMap<number, number>;

  public constructor(turns: readonly HandoverTurn[]) {
    const places = new Map<number, number>();
    for (const [index, turn] of turns.entries())
      for (const sequence of [turn.sequence, ...turn.placed])
        places.set(sequence, index);
    this.turns = new Map([...places].toSorted((t, u) => t[0] - u[0]));
  }

  public leaveAllOut(): LeftOutTurns {
    return LeftOutTurns.all(this.turns);
  }

  public rangesOf(chosen: (index: number) => boolean): HandoverRange[] {
    const ranges: HandoverRange[] = [];
    let from: number | null = null;
    let to = 0;
    for (const [sequence, index] of this.turns) {
      if (chosen(index)) {
        from ??= sequence;
        to = sequence;
        continue;
      }
      if (!Object.isNull(from))
        ranges.push(new HandoverRange(from, to));
      from = null;
    }
    return Object.isNull(from) ? ranges : [...ranges, new HandoverRange(from, to)];
  }
}
