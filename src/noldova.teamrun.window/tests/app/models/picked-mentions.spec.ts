/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TeammateMention } from "@noldova/teamrun.protocol";

import { PickedMentions } from "../../../src/app/models/picked-mentions";
import { PickedMentionsCase } from "../../fixtures/picked-mentions-case.fixture";

describe("PickedMentions", () => {
  const available = [new TeammateMention("dev", "Anna Dev"), new TeammateMention("docs", "Anna Docs"), new TeammateMention("bob", "Robert"),
    new TeammateMention("carol", "Bob"), new TeammateMention("code", "Code Reviewer")];

  it.each([
    new PickedMentionsCase("a text without a picked name", "Ask @Anna and @Bob", "Ask @Anna and @Bob"),
    new PickedMentionsCase("a picked name that is whole", "Ask [@Anna Dev](mention:dev) please", "Ask @Anna Dev please"),
    new PickedMentionsCase("a first word that only one teammate has", "Ask [@Code](mention:code) please", "Ask @Code please"),
    new PickedMentionsCase("a first word that two teammates share", "Ask [@Anna](mention:dev) and [@Anna](mention:docs) please",
      "Ask @Anna Dev and @Anna Docs please"),
    new PickedMentionsCase("a shortened name before another teammate's last word", "Ask [@Anna](mention:dev) Docs", "Ask @Anna Dev Docs"),
    new PickedMentionsCase("an old name that another teammate has now", "Ask [@Bob](mention:bob) and [@Bob](mention:carol)", "Ask @Robert and @Bob"),
    new PickedMentionsCase("a teammate who is gone", "Ask [@Dan](mention:dan) please", "Ask @Dan please")
  ])("gives $kind the names that find the teammates picked", ({ value, named }) => {
    expect(PickedMentions.named(value, available)).toBe(named);
  });
});
