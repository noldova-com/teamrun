/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ProviderMode } from "@noldova/teamrun.protocol";

import { UnaskedLevel } from "../../../src/app/models/unasked-level";

describe("UnaskedLevel", () => {
  it("orders the modes by what they do without asking", () => {
    const modes = [new ProviderMode("read", "Read", null, false, true), new ProviderMode("ask", "Ask", null, false, false, false, true), new ProviderMode("plain", "Plain"),
      new ProviderMode("edit", "Edit", null, false, false, true), new ProviderMode("full", "Full", null, true)];

    const levels = modes.map(t => UnaskedLevel.of(t, 0));

    expect(levels).toEqual([...new Set(levels)].toSorted((a, b) => a - b));
    expect(levels).toHaveLength(modes.length);
    expect([levels[0], levels.at(-1)]).toEqual([UnaskedLevel.READS, UnaskedLevel.UNRESTRICTED]);
  });

  it("takes a mode the provider doesn't list as the level it is given", () => {
    expect([UnaskedLevel.READS, UnaskedLevel.UNRESTRICTED].map(t => UnaskedLevel.of(undefined, t))).toEqual([UnaskedLevel.READS, UnaskedLevel.UNRESTRICTED]);
  });
});
