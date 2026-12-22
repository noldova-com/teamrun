/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PullRequestDeniedException } from "../../../src/app/exceptions/pull-request-denied.exception";

describe("PullRequestDeniedException", () => {
  it("carries its name and why the pull request can't be seen", () => {
    const exception = new PullRequestDeniedException("Sign in to GitHub to see it.");

    expect([exception.name, exception.message]).toEqual(["PullRequestDeniedException", "Sign in to GitHub to see it."]);
  });
});
