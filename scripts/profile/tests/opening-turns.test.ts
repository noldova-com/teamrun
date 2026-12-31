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
  it("gives each of four copies each place twice in eight turns", () => {
    const orders = Array.from({ length: 8 }, (_, t) => OpeningTurns.orderOf(["a", "b", "c", "d"], t + 1).join(""));
    assert.deepEqual(orders, ["abcd", "dcba", "bcda", "adcb", "cdab", "badc", "dabc", "cbad"]);
    for (const copy of ["a", "b", "c", "d"])
      assert.deepEqual(orders.map(t => t.indexOf(copy)).toSorted(), [0, 0, 1, 1, 2, 2, 3, 3]);
  });

  it("starts over after eight turns", () => {
    assert.deepEqual(OpeningTurns.orderOf(["a", "b", "c", "d"], 9), OpeningTurns.orderOf(["a", "b", "c", "d"], 1));
  });
});
