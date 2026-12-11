/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ReviewDecisionMissingException } from "../../../src/app/exceptions/review-decision-missing.exception";

describe("ReviewDecisionMissingException", () => {
  it("carries its name and the pull request's address, and says GitHub gave no review decision for it", () => {
    const exception = new ReviewDecisionMissingException("https://github.com/noldova-com/app/pull/7");

    expect([exception.name, exception.url, exception.message]).toEqual(["ReviewDecisionMissingException", "https://github.com/noldova-com/app/pull/7",
      "GitHub gave no review decision for https://github.com/noldova-com/app/pull/7."]);
  });
});
