/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SentRecipient } from "../../../src/app/models/sent-recipient";
import { ToolStepTitles } from "../../fixtures/tool-step-titles.fixture";

describe("SentRecipient", () => {
  it("has its teammate's present name, or the name it had when that teammate is gone or was never known", () => {
    const teammates = [ToolStepTitles.teammate("bob", "Robert")];

    expect([new SentRecipient("bob", "Bob"), new SentRecipient("ana", "Ana"), new SentRecipient(null, "Max")].map(t => t.nameIn(teammates)))
      .toEqual(["Robert", "Ana", "Max"]);
  });
});
