/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ProviderKindInstallation, ProviderKindInstallState } from "@noldova/teamrun.protocol";

import { ProviderInstallLine } from "../../../src/app/models/provider-install-line";

describe("ProviderInstallLine", () => {
  it("keeps an installation with its kind's name and text", () => {
    const installation = new ProviderKindInstallation("codex", ProviderKindInstallState.Installing);
    const line = new ProviderInstallLine(installation, "Codex", "Installing…");

    expect([line.installation, line.name, line.text]).toEqual([installation, "Codex", "Installing…"]);
  });
});
