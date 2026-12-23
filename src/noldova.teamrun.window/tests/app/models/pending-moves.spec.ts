/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PendingMoves } from "../../../src/app/models/pending-moves";

describe("PendingMoves", () => {
  it("holds a move by its reply and its step, so the same step of another reply isn't held", () => {
    const moves = new PendingMoves().with("m2", 1).with("m2", 4);

    expect([moves.has("m2", 1), moves.has("m2", 4), moves.has("m3", 1), moves.has("m2", 2)]).toEqual([true, true, false, false]);
    expect([...moves.sequencesOf("m2")]).toEqual([1, 4]);
    expect([...moves.sequencesOf("m3")]).toEqual([]);
  });

  it("lets go of one move and keeps the others, and forgets a reply with none left", () => {
    const moves = new PendingMoves().with("m2", 1).with("m2", 4).with("m3", 1);

    const one = moves.without("m2", 1);
    const none = one.without("m2", 4);

    expect([...one.sequencesOf("m2")]).toEqual([4]);
    expect([none.has("m2", 4), none.has("m3", 1), [...none.sequencesOf("m2")]]).toEqual([false, true, []]);
    expect(moves.has("m2", 1)).toBe(true);
  });
});
