/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { GroupChoice } from "../../../src/app/models/group-choice";

describe("GroupChoice", () => {
  let kept: Map<string, GroupChoice>;

  beforeEach(() => {
    kept = new Map();
  });

  it("is kept under its group's first reply while anything holds it, and forgotten once nothing does and nobody chose", () => {
    const choice = new GroupChoice("m1", null, kept);

    const first = choice.hold();
    const second = choice.hold();
    const held = [...kept.entries()];
    first();
    const stillHeld = kept.get("m1");
    second();

    expect(held).toEqual([["m1", choice]]);
    expect(stillHeld).toBe(choice);
    expect(kept.size).toBe(0);
  });

  it("stays kept once nothing holds it when someone opened or closed the group", () => {
    const opened = new GroupChoice("m1", true, kept);
    const closed = new GroupChoice("m2", null, kept);

    opened.hold()();
    const release = closed.hold();
    closed.open.set(false);
    release();

    expect([...kept.keys()]).toEqual(["m1", "m2"]);
    expect([opened.open(), closed.open()]).toEqual([true, false]);
  });

  it("is kept again when held after it was forgotten", () => {
    const choice = new GroupChoice("m1", null, kept);

    choice.hold()();
    const forgotten = kept.size;
    choice.hold();

    expect(forgotten).toBe(0);
    expect(kept.get("m1")).toBe(choice);
  });
});
