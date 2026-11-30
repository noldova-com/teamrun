/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ProviderAbility } from "@noldova/teamrun.protocol";

import { AbilityGroupView } from "../../../src/app/models/ability-group-view";
import { AbilityRow } from "../../../src/app/models/ability-row";

describe("AbilityGroupView", () => {
  it("keeps its group's title and rows", () => {
    const row = new AbilityRow(ProviderAbility.Resume, "resume", "Resume", "Yes", true, null);
    const group = new AbilityGroupView("Chats", [row]);

    expect([group.title, group.rows]).toEqual(["Chats", [row]]);
  });
});
