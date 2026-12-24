/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";

import { KeyedSignals } from "../../../src/app/models/keyed-signals";

describe("KeyedSignals", () => {
  it("works a key's value out once, and again only when what it read changes", () => {
    const first = signal(1);
    const second = signal(10);
    const worked: string[] = [];
    const values = new KeyedSignals((key: string): number => {
      worked.push(key);
      return key === "first" ? first() : second();
    }, new Map());

    expect([values.of("first"), values.of("second"), values.of("first")]).toEqual([1, 10, 1]);
    second.set(20);
    expect([values.of("first"), values.of("second")]).toEqual([1, 20]);
    expect(worked).toEqual(["first", "second", "second"]);
  });

  it("keeps a list that holds the same items as before", () => {
    const items = signal<readonly string[]>(["a", "b"]);
    const lists = new KeyedSignals((count: number): readonly string[] => items().slice(0, count), new Map(), KeyedSignals.areSame);
    const known = lists.of(1);
    items.set(["a", "c"]);

    expect(lists.of(1)).toBe(known);
    expect([KeyedSignals.areSame(["a"], ["b"]), KeyedSignals.areSame(["a"], ["a", "b"])]).toEqual([false, false]);
  });
});
