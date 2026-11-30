/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ProviderKindInstallation, ProviderKindInstallState } from "@noldova/teamrun.protocol";

import { ProviderGroup } from "../../../src/app/models/provider-group";

describe("ProviderGroup", () => {
  it("keeps a kind's name, rows and installation, or none", () => {
    const installation = new ProviderKindInstallation("codex", ProviderKindInstallState.Installed);

    expect([new ProviderGroup("codex", "Codex", [], installation), new ProviderGroup("grok", "Grok", [], null)].map(t => [t.kind, t.name, t.rows, t.installation]))
      .toEqual([["codex", "Codex", [], installation], ["grok", "Grok", [], null]]);
  });
});
