/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ResetChoice } from "../../../src/app/models/reset-choice";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("ResetChoice", () => {
  it("keeps whose reset it is, which one, its name and what is asked before it is used", () => {
    const choice = new ResetChoice(SampleData.provider, "r1", "Full reset, ends Dec 25", "Use this reset now?");

    expect([choice.provider, choice.resetId, choice.name, choice.question]).toEqual([SampleData.provider, "r1", "Full reset, ends Dec 25", "Use this reset now?"]);
  });
});
