/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Harness, Teammate } from "@noldova/teamrun.protocol";

import { StepRoster } from "../../../src/app/models/step-roster";

describe("StepRoster", () => {
  it("keeps the teammates and the reply's own one, and has neither when nothing is known", () => {
    const bob = new Teammate("bob", "Bob", null, "a1", Harness.Provider, null, null, "t", "t");
    const roster = new StepRoster([bob], "bob");

    expect([roster.teammates, roster.senderId]).toEqual([[bob], "bob"]);
    expect([StepRoster.none.teammates, StepRoster.none.senderId]).toEqual([[], null]);
  });
});
