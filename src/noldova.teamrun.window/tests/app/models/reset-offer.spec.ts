/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ResetChoice } from "../../../src/app/models/reset-choice";
import { ResetOffer } from "../../../src/app/models/reset-offer";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("ResetOffer", () => {
  it("keeps how the row names the resets, the one it offers itself, those to choose from and how many more there are", () => {
    const choice = new ResetChoice(SampleData.provider, "r1", "Full reset, ends Dec 25", "Use this reset now?");
    const offer = new ResetOffer("3 free resets", null, [choice], "and 2 more");
    const only = new ResetOffer("1 free reset", choice);

    expect([offer.text, offer.next, offer.choices, offer.more]).toEqual(["3 free resets", null, [choice], "and 2 more"]);
    expect([only.next, only.choices, only.more]).toEqual([choice, [], null]);
  });
});
