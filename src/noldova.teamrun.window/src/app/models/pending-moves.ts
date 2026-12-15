/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PendingMoves {
  private static readonly none: ReadonlySet<number> = new Set();

  private readonly moves: ReadonlyMap<string, ReadonlySet<number>>;

  public constructor(moves: ReadonlyMap<string, ReadonlySet<number>> = new Map()) {
    this.moves = moves;
  }

  public has(messageId: string, sequence: number): boolean {
    return this.sequencesOf(messageId).has(sequence);
  }

  public sequencesOf(messageId: string): ReadonlySet<number> {
    return this.moves.get(messageId) ?? PendingMoves.none;
  }

  public with(messageId: string, sequence: number): PendingMoves {
    return new PendingMoves(new Map([...this.moves, [messageId, new Set([...this.sequencesOf(messageId), sequence])]]));
  }

  public without(messageId: string, sequence: number): PendingMoves {
    const left = [...this.sequencesOf(messageId)].filter(t => t !== sequence);
    const moves = new Map(this.moves);
    if (left.length === 0)
      moves.delete(messageId);
    else
      moves.set(messageId, new Set(left));
    return new PendingMoves(moves);
  }
}
