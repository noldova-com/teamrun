/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Department, OrganizationParent, TeammatePlacement } from "@noldova/teamrun.protocol";

import { OrganizationExplorer } from "../../../src/app/models/organization-explorer";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { TeammateFixture } from "../../fixtures/teammate.fixture";

describe("OrganizationExplorer", () => {

  it("lists the teammates outside any department and each department under its path in tree order, each one's teammates in placement order with a teammate's own reports right after it, leaving out teammates with no place", () => {
    const [ada, bea, cy, dee, eve] = [TeammateFixture.plain("ada", "Ada"), TeammateFixture.plain("bea", "Bea"), TeammateFixture.plain("cy", "Cy"), TeammateFixture.plain("dee", "Dee"), TeammateFixture.plain("eve", "Eve")];
    const organization = SampleData.organizationOf([
      new Department("design", "Design", "department", OrganizationParent.person, null, 0, "c", "u"),
      new Department("ui", "UI", "department", OrganizationParent.department("design"), null, 0, "c", "u"),
      new Department("ops", "Ops", "department", OrganizationParent.teammate("ada"), null, 0, "c", "u")
    ], [new TeammatePlacement("ada", OrganizationParent.person, 0), new TeammatePlacement("eve", OrganizationParent.department("design"), 0),
      new TeammatePlacement("bea", OrganizationParent.department("design"), 1), new TeammatePlacement("cy", OrganizationParent.department("ui"), 0),
      new TeammatePlacement("dee", OrganizationParent.teammate("eve"), 0)]);

    const explorer = OrganizationExplorer.of(organization, [eve, dee, cy, bea, ada]);

    expect([explorer.id, explorer.name, explorer.folder, explorer.key]).toEqual([organization.id, "My organization", null, `organization:${organization.id}`]);
    expect(explorer.teammates.map(t => t.id)).toEqual(["ada"]);
    expect(explorer.departments.map(t => [t.id, t.path, t.type?.id ?? null, t.teammates.map(u => u.id)]))
      .toEqual([["design", "Design", "department", ["eve", "dee", "bea"]], ["ui", "Design › UI", "department", ["cy"]], ["ops", "Ops", "department", []]]);
  });
});
