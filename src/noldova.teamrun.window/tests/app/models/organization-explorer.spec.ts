/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Department, Harness, OrganizationParent, Teammate, TeammatePlacement } from "@noldova/teamrun.protocol";

import { OrganizationExplorer } from "../../../src/app/models/organization-explorer";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("OrganizationExplorer", () => {
  const teammate = (id: string, name: string): Teammate => new Teammate(id, name, null, "a1", Harness.Provider, null, null, "t", "t");

  it("lists the teammates outside any department and each department under its path in tree order, each one's teammates in name order, leaving out teammates with no place", () => {
    const [ada, bea, cy, dee, eve] = [teammate("ada", "Ada"), teammate("bea", "Bea"), teammate("cy", "Cy"), teammate("dee", "Dee"), teammate("eve", "Eve")];
    const organization = SampleData.organizationOf([
      new Department("design", "Design", "department", OrganizationParent.person, null, 0, "c", "u"),
      new Department("ui", "UI", "department", OrganizationParent.department("design"), null, 0, "c", "u"),
      new Department("ops", "Ops", "department", OrganizationParent.teammate("ada"), null, 0, "c", "u")
    ], [new TeammatePlacement("ada", OrganizationParent.person, 0), new TeammatePlacement("eve", OrganizationParent.department("design"), 0),
      new TeammatePlacement("bea", OrganizationParent.department("design"), 1), new TeammatePlacement("cy", OrganizationParent.department("ui"), 0)]);

    const explorer = OrganizationExplorer.of(organization, [eve, dee, cy, bea, ada]);

    expect([explorer.id, explorer.name, explorer.folder, explorer.key]).toEqual([organization.id, "My organization", null, `organization:${organization.id}`]);
    expect(explorer.teammates.map(t => t.id)).toEqual(["ada"]);
    expect(explorer.departments.map(t => [t.id, t.path, t.type?.id ?? null, t.teammates.map(u => u.id)]))
      .toEqual([["design", "Design", "department", ["bea", "eve"]], ["ui", "Design › UI", "department", ["cy"]], ["ops", "Ops", "department", []]]);
  });
});
