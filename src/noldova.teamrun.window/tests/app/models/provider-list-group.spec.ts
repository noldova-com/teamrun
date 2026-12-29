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
import { ProviderRow } from "../../../src/app/models/provider-row";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("ProviderListGroup", () => {
  const found = new ProviderFoundRow(new DiscoveredProfile("codex", "D:\\profiles\\codex-lab", "codex-lab", false, AuthStatus.LoggedIn), "Found", "found", "green",
    "lab", "", false, null);

  it("keeps a kind's rows, found profiles, note and installation, by default none", () => {
    const installation = new ProviderKindInstallation("codex", ProviderKindInstallState.Installed);
    const groups = [new ProviderListGroup("codex", "Codex", [], [found]), new ProviderListGroup("codex", "Codex", [], [], "Install it first.", installation,
      "Updated to 1.2.0")];

    expect(groups.map(t => [t.kind, t.name, t.rows, t.found, t.note, t.installation, t.noteDetail]))
      .toEqual([["codex", "Codex", [], [found], null, null, null], ["codex", "Codex", [], [], "Install it first.", installation, "Updated to 1.2.0"]]);
  });

  it("counts its rows and found profiles together", () => {
    const row = new ProviderRow(SampleData.provider, "Signed in", "green", "me", "", false, false, false, null, null, "Pro", [], null, null, null);

    expect([new ProviderListGroup("codex", "Codex", [], []).count, new ProviderListGroup("codex", "Codex", [], [found, found]).count,
      new ProviderListGroup("codex", "Codex", [row], [found]).count]).toEqual([0, 2, 2]);
  });
});
