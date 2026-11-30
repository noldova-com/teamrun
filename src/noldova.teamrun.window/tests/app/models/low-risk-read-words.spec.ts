/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LowRiskReadWords } from "../../../src/app/models/low-risk-read-words";

describe("LowRiskReadWords", () => {
  it("keeps the words for a changed and an unchanged read", () => {
    const words = new LowRiskReadWords("Changed", "Same");

    expect([words.changed, words.same]).toEqual(["Changed", "Same"]);
  });
});
