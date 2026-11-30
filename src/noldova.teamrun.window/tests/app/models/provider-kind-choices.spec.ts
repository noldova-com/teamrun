/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ProviderKindChoices } from "../../../src/app/models/provider-kind-choices";

describe("ProviderKindChoices", () => {
  it("keeps the kinds offered and why each taken one is", () => {
    const taken = new Map([["grok", "Already added."]]);
    const choices = new ProviderKindChoices(["codex", "grok"], taken);

    expect([choices.kinds, choices.taken]).toEqual([["codex", "grok"], taken]);
  });
});
