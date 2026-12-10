/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ProviderAbility } from "@noldova/teamrun.protocol";

import { AbilityRow } from "../../../src/app/models/ability-row";

describe("AbilityRow", () => {
  it("keeps an ability's setting, name, answer, whether it works, its description and each platform's own answer, none unless given", () => {
    const row = new AbilityRow(ProviderAbility.Fork, "fork", "Fork", "No", false, "Starts a new chat from a reply.", ["macOS: Works"]);

    expect([row.ability, row.settingId, row.name, row.answer, row.works, row.description, row.platforms])
      .toEqual([ProviderAbility.Fork, "fork", "Fork", "No", false, "Starts a new chat from a reply.", ["macOS: Works"]]);
    expect(new AbilityRow(ProviderAbility.Fork, "fork", "Fork", "No", false, null).platforms).toEqual([]);
  });
});
