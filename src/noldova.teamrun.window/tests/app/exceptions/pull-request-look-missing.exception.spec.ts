/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ReferenceState } from "@noldova/git.hosting.protocol";

import { PullRequestLookMissingException } from "../../../src/app/exceptions/pull-request-look-missing.exception";

describe("PullRequestLookMissingException", () => {
  it("carries its name and the state, and says the GitHub module has no look for it", () => {
    const exception = new PullRequestLookMissingException(ReferenceState.ClosedDone);

    expect([exception.name, exception.state, exception.message]).toEqual(["PullRequestLookMissingException", ReferenceState.ClosedDone,
      "The GitHub module has no look for a ClosedDone pull request."]);
  });
});
