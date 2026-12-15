/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ToolCallStatus } from "@noldova/ui.components.angular";

import { KeptRows } from "../../../src/app/models/kept-rows";
import { StepCalls } from "../../fixtures/step-calls.fixture";

describe("KeptRows", () => {
  it("keeps the rows whose step stayed as it was, and takes the changed and the new ones", () => {
    const kept = new KeptRows();
    const first = kept.of([StepCalls.row("1"), StepCalls.row("2", ToolCallStatus.Running)]);
    const second = kept.of([StepCalls.row("1"), StepCalls.row("2"), StepCalls.row("3")]);

    expect(second.map(t => [t.key, t.call?.status])).toEqual(["1", "2", "3"].map(t => [t, ToolCallStatus.Succeeded]));
    expect(second.map(t => first.includes(t))).toEqual([true, false, false]);
  });

  it("forgets a row that went", () => {
    const kept = new KeptRows();
    const first = kept.of([StepCalls.row("1")]);
    kept.of([]);

    expect(kept.of([StepCalls.row("1")])[0]).not.toBe(first[0]);
  });
});
