/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed } from "@angular/core";

import { PlaceSignals } from "../../../src/app/models/place-signals";

describe("PlaceSignals", () => {
  it("tells a place's reader when what stands there changed, and no reader of another place", () => {
    const rows = new Map([[1, "a"], [2, "b"]]);
    const places = new PlaceSignals((sequence: number): string | null => rows.get(sequence) ?? null);
    const worked: number[] = [];
    const [first, second] = [1, 2].map(t => computed(() => {
      worked.push(t);
      return places.at(t);
    }));
    const before = [first?.(), second?.(), places.at(3)];
    rows.set(2, "c");
    rows.set(9, "z");
    [1, 2, 9].forEach(t => places.tell(t));

    expect(before).toEqual(["a", "b", null]);
    expect([first?.(), second?.(), places.at(9)]).toEqual(["a", "c", "z"]);
    expect(worked).toEqual([1, 2, 2]);
  });
});
