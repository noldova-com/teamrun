/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { CreatedPullRequest } from "@noldova/teamrun.protocol";

import { CreatedPullRequestChange } from "../../../src/app/models/created-pull-request-change";
import { PullRequestSamples } from "../../fixtures/pull-request-samples.fixture";

describe("CreatedPullRequestChange", () => {
  const first = PullRequestSamples.created("c1", "lib", 3, "fix");
  const second = PullRequestSamples.created("c1", "lib", 4, "next");
  const numbersOf = (created: ReadonlyMap<string, readonly CreatedPullRequest[]>): readonly number[] => (created.get("c1") ?? []).map(t => t.number);

  it("puts an opened pull request first and once, and takes a released one away, without changing the list it starts from", () => {
    const list = new Map([["c1", [first]]]);

    const opened = new CreatedPullRequestChange(second, false).applyTo(new CreatedPullRequestChange(second, false).applyTo(list));
    const released = new CreatedPullRequestChange(first, true).applyTo(opened);

    expect([numbersOf(list), numbersOf(opened), numbersOf(released)]).toEqual([[3], [4, 3], [4]]);
    expect(numbersOf(new CreatedPullRequestChange(first, true).applyTo(new Map()))).toEqual([]);
  });
});
