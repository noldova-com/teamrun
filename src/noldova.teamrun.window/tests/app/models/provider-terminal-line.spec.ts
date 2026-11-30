/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ProviderTerminalLine } from "../../../src/app/models/provider-terminal-line";

describe("ProviderTerminalLine", () => {
  it("keeps a terminal's provider, session and title", () => {
    const made = new ProviderTerminalLine("a1", "s1", "Sign in");

    expect([made.providerId, made.sessionId, made.title]).toEqual(["a1", "s1", "Sign in"]);
  });
});
