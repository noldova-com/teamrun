/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed } from "@angular/core";

import { ToldSignals } from "../../../src/app/models/told-signals";

describe("ToldSignals", () => {
  it("tells a key's reader when its value changed, and no reader of another key", () => {
    const rows = new Map([[1, "a"], [2, "b"]]);
    const places = new ToldSignals((sequence: number): string | null => rows.get(sequence) ?? null);
    const worked: number[] = [];
    const [first, second] = [1, 2].map(t => computed(() => {
      worked.push(t);
      return places.of(t);
    }));
    const before = [first?.(), second?.(), places.of(3)];
    rows.set(2, "c");
    rows.set(9, "z");
    [1, 2, 9].forEach(t => places.tell(t));

    expect(before).toEqual(["a", "b", null]);
    expect([first?.(), second?.(), places.of(9)]).toEqual(["a", "c", "z"]);
    expect(worked).toEqual([1, 2, 2]);
  });
});
