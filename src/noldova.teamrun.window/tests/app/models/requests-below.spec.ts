/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Chat, Department, OrganizationParent, TeammatePlacement } from "@noldova/teamrun.protocol";

import { OrganizationChats } from "../../fixtures/organization-chats.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { RequestsBelow } from "../../../src/app/models/requests-below";

describe("RequestsBelow", () => {
  const { alice, bob, elsewhere } = OrganizationChats;
  const underAlice = SampleData.organizationOf([new Department("d1", "Trails", "department", OrganizationParent.teammate("nora"), null, 0, "c", "u")],
    [new TeammatePlacement("alice", OrganizationParent.person, 0), new TeammatePlacement("nora", OrganizationParent.teammate("alice"), 0),
      new TeammatePlacement("bob", OrganizationParent.department("d1"), 0)]);
  const leadsEachOther = SampleData.organizationOf([new Department("d1", "Trails", "department", OrganizationParent.person, "nora", 0, "c", "u")],
    [new TeammatePlacement("bob", OrganizationParent.department("d1"), 0), new TeammatePlacement("nora", OrganizationParent.teammate("bob"), 0),
      new TeammatePlacement("alice", OrganizationParent.person, 0)]);

  it("finds a teammate below at any depth, and none beside, above or in another organization", () => {
    const cases: readonly (readonly (Chat | null)[])[] = [[bob, alice], [alice, bob], [alice, alice], [elsewhere, alice], [SampleData.conversation, alice], [bob, SampleData.conversation],
      [null, alice], [bob, null]];

    expect(cases.map(([chat = null, top = null]) => RequestsBelow.isBelow(chat, top, [underAlice]))).toEqual([true, false, false, false, false, false, false, false]);
    expect(RequestsBelow.isBelow(bob, alice, [])).toBe(false);
    expect(RequestsBelow.isBelow(bob, alice, [OrganizationChats.organization])).toBe(false);
  });

  it("ends in an organization whose leaders lead each other", () => {
    expect(RequestsBelow.isBelow(bob, alice, [leadsEachOther])).toBe(false);
  });
});
