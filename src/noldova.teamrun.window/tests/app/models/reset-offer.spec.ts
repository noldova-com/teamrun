/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ResetOffer } from "../../../src/app/models/reset-offer";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("ResetOffer", () => {
  it("keeps whose reset it is, which one, how the row names it and what is asked before it is used, and when each ends", () => {
    const offer = new ResetOffer(SampleData.provider, "r1", "1 free reset", "Use your free reset now?", ["Dec 25"]);

    expect([offer.provider, offer.resetId, offer.text, offer.question, offer.dates]).toEqual([SampleData.provider, "r1", "1 free reset", "Use your free reset now?", ["Dec 25"]]);
  });
});
