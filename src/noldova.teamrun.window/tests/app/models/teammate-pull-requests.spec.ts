/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TeammateSourceState } from "../../../src/app/enums/teammate-source-state";
import type { TeammatePullRequest } from "../../../src/app/models/teammate-pull-request";
import { TeammatePullRequests } from "../../../src/app/models/teammate-pull-requests";

describe("TeammatePullRequests", () => {
  it("keeps its own copy of the items, with no failure by default, and starts reading", () => {
    const items: TeammatePullRequest[] = [];
    const shown = new TeammatePullRequests(TeammateSourceState.Shown, items);

    expect([shown.state, shown.items, shown.items === items, shown.failure, new TeammatePullRequests(TeammateSourceState.SignedOut, [], "Sign in.").failure,
      TeammatePullRequests.reading.state, TeammatePullRequests.reading.items]).toEqual([TeammateSourceState.Shown, [], false, "", "Sign in.",
      TeammateSourceState.Reading, []]);
  });
});
