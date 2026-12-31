/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { HandoverRange } from "./handover-range.js";

export class LeftOutTurns {
  private readonly sequences: readonly number[];
  private readonly placesOf: ReadonlyMap<number, readonly number[]>;
  private readonly spans: readonly HandoverRange[];

  private constructor(sequences: readonly number[], placesOf: ReadonlyMap<number, readonly number[]>, spans: readonly HandoverRange[]) {
    this.sequences = sequences;
    this.placesOf = placesOf;
    this.spans = spans;
  }

  public static all(turns: ReadonlyMap<number, number>): LeftOutTurns {
    const placesOf = new Map<number, number[]>();
    let place = 0;
    for (const index of turns.values()) {
      const places = placesOf.get(index) ?? [];
      places.push(place++);
      placesOf.set(index, places);
    }
    return new LeftOutTurns([...turns.keys()], placesOf, place === 0 ? [] : [new HandoverRange(0, place - 1)]);
  }

  public get ranges(): HandoverRange[] {
    return this.spans.map(t => new HandoverRange(this.sequences[t.from]!, this.sequences[t.to]!));
  }

  public without(index: number): LeftOutTurns {
    let spans = this.spans;
    for (const place of this.placesOf.get(index) ?? [])
      spans = spans.flatMap(t => place < t.from || place > t.to ? [t]
        : [new HandoverRange(t.from, place - 1), new HandoverRange(place + 1, t.to)].filter(u => u.from <= u.to));
    return new LeftOutTurns(this.sequences, this.placesOf, spans);
  }
}
