/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ProviderKindCard } from "../../../src/app/models/provider-kind-card";

describe("ProviderKindCard", () => {
  it("keeps a kind's card, by default not taken", () => {
    const cards = [new ProviderKindCard("codex", "Codex", "Signed in", false, null), new ProviderKindCard("grok", "Grok", "One account only", true, null, "Already added.")];

    expect(cards.map(t => [t.id, t.name, t.note, t.isWarning, t.row, t.takenReason]))
      .toEqual([["codex", "Codex", "Signed in", false, null, null], ["grok", "Grok", "One account only", true, null, "Already added."]]);
  });
});
