/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ToolCallViews } from "@noldova/ui.components.angular";

import { SameContent } from "../../../src/app/models/same-content";
import { StepCalls } from "../../fixtures/step-calls.fixture";

describe("SameContent", () => {
  it("finds two steps with the same content the same, and tells a change of any part of them, also of a step inside", () => {
    expect(SameContent.of(StepCalls.listing(), StepCalls.listing())).toBe(true);
    expect([StepCalls.listing(2), StepCalls.listing(1, "pwd"), StepCalls.listing(1, "ls", "Read: b.ts")].map(t => SameContent.of(StepCalls.listing(), t)))
      .toEqual([false, false, false]);
  });

  it("compares what a person opened in a step", () => {
    expect(SameContent.of(StepCalls.openedViews(true), StepCalls.openedViews(true))).toBe(true);
    expect([StepCalls.openedViews(false), ToolCallViews.empty].map(t => SameContent.of(StepCalls.openedViews(true), t))).toEqual([false, false]);
  });

  it("tells a value from none, and lists and maps of another length or order apart", () => {
    const call = StepCalls.listing();

    expect([SameContent.of(null, call), SameContent.of(call, null), SameContent.of("1", 1), SameContent.of(1, call)]).toEqual([false, false, false, false]);
    expect([SameContent.of([1, 2], [1, 2]), SameContent.of([1, 2], [2, 1]), SameContent.of([1], [1, 2])]).toEqual([true, false, false]);
    expect([SameContent.of(new Map([["1", "a"]]), new Map([["1", "a"]])), SameContent.of(new Map([["1", "a"]]), new Map([["1", "b"]]))]).toEqual([true, false]);
  });
});
