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
  it("keeps whose reset it is, which one, its name, what is asked before it is used and what the provider says it gives back", () => {
    const choice = new ResetChoice(SampleData.provider, "r1", "Full reset, ends Dec 25", "Use this reset now?", "Resets it all.");

    expect([choice.provider, choice.resetId, choice.name, choice.question, choice.description]).toEqual([SampleData.provider, "r1", "Full reset, ends Dec 25", "Use this reset now?", "Resets it all."]);
    expect(new ResetChoice(SampleData.provider, null, "1 free reset", "Use your free reset now?").description).toBeNull();
  });
});
