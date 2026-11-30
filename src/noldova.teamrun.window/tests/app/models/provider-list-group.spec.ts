/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AuthStatus, DiscoveredProfile, ProviderKindInstallation, ProviderKindInstallState } from "@noldova/teamrun.protocol";

import { ProviderFoundRow } from "../../../src/app/models/provider-found-row";
import { ProviderListGroup } from "../../../src/app/models/provider-list-group";

describe("ProviderListGroup", () => {
  const found = new ProviderFoundRow(new DiscoveredProfile("codex", "D:\\profiles\\codex-lab", "codex-lab", false, AuthStatus.LoggedIn), "Found", "found", "green",
    "lab", "", false, null);

  it("keeps a kind's rows, found profiles, note and installation, by default none", () => {
    const installation = new ProviderKindInstallation("codex", ProviderKindInstallState.Installed);
    const groups = [new ProviderListGroup("codex", "Codex", [], [found]), new ProviderListGroup("codex", "Codex", [], [], "Install it first.", installation)];

    expect(groups.map(t => [t.kind, t.name, t.rows, t.found, t.note, t.installation]))
      .toEqual([["codex", "Codex", [], [found], null, null], ["codex", "Codex", [], [], "Install it first.", installation]]);
  });

  it("counts its rows and found profiles together", () => {
    expect([new ProviderListGroup("codex", "Codex", [], []).count, new ProviderListGroup("codex", "Codex", [], [found, found]).count]).toEqual([0, 2]);
  });
});
