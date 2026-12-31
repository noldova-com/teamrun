/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { OpeningTurns } from "../opening-turns.ts";

describe("OpeningTurns", () => {
  it("gives each of four copies each place once in four turns, and puts each once right after each other one", () => {
    const orders = Array.from({ length: 4 }, (_, t) => OpeningTurns.orderOf(["a", "b", "c", "d"], t + 1).join(""));
    assert.deepEqual(orders, ["abdc", "bcad", "cdba", "dacb"]);
    for (const copy of ["a", "b", "c", "d"])
      assert.deepEqual(orders.map(t => t.indexOf(copy)).toSorted(), [0, 1, 2, 3]);
    assert.equal(new Set(orders.flatMap(t => [t.slice(0, 2), t.slice(1, 3), t.slice(2)])).size, 12);
  });

  it("starts over after four turns", () => {
    assert.deepEqual(OpeningTurns.orderOf(["a", "b", "c", "d"], 5), OpeningTurns.orderOf(["a", "b", "c", "d"], 1));
  });
});
