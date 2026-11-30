/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AuthStatus, DiscoveredProfile } from "@noldova/teamrun.protocol";

import { ProviderFoundRow } from "../../../src/app/models/provider-found-row";

describe("ProviderFoundRow", () => {
  it("keeps what a found profile's row shows", () => {
    const profile = new DiscoveredProfile("codex", "D:\\profiles\\codex-lab", "codex-lab", false, AuthStatus.LoggedIn);
    const row = new ProviderFoundRow(profile, "Found", "Not added", "green", "lab@example.com", "Personal", true, "Plus");

    expect([row.profile, row.status, row.state, row.dot, row.account, row.accountDetail, row.isNote, row.plan])
      .toEqual([profile, "Found", "Not added", "green", "lab@example.com", "Personal", true, "Plus"]);
  });
});
