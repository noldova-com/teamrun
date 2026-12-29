/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Department, OrganizationParent, TeammatePlacement } from "@noldova/teamrun.protocol";

import { OrganizationExplorer } from "../../../src/app/models/organization-explorer";
import { ProjectsLayout } from "../../../src/app/models/projects-layout";
import { Resources } from "../../../src/resources";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { TeammateFixture } from "../../fixtures/teammate.fixture";

describe("OrganizationExplorer", () => {

  it("lists the teammates outside any department and each unit under its parent by its own name, each one's teammates in placement order with a teammate's own reports right after it, leaving out teammates with no place", () => {
    const [ada, bea, cy, dee, eve] = [TeammateFixture.plain("ada", "Ada"), TeammateFixture.plain("bea", "Bea"), TeammateFixture.plain("cy", "Cy"), TeammateFixture.plain("dee", "Dee"), TeammateFixture.plain("eve", "Eve")];
    const organization = SampleData.organizationOf([
      new Department("design", "Design", "department", OrganizationParent.person, null, 0, "c", "u"),
      new Department("ui", "UI", "department", OrganizationParent.department("design"), null, 0, "c", "u"),
      new Department("ops", "Ops", "department", OrganizationParent.teammate("ada"), null, 0, "c", "u")
    ], [new TeammatePlacement("ada", OrganizationParent.person, 0), new TeammatePlacement("eve", OrganizationParent.department("design"), 0),
      new TeammatePlacement("bea", OrganizationParent.department("design"), 1), new TeammatePlacement("cy", OrganizationParent.department("ui"), 0),
      new TeammatePlacement("dee", OrganizationParent.teammate("eve"), 0)]);

    const explorer = OrganizationExplorer.of(organization, [eve, dee, cy, bea, ada], new ProjectsLayout());

    expect([explorer.id, explorer.name, explorer.folder, explorer.key]).toEqual([organization.id, "My organization", null, `organization:${organization.id}`]);
    expect(explorer.teammates.map(t => t.id)).toEqual(["ada"]);
    expect([...explorer.departments, ...explorer.departments.flatMap(t => t.departments)].map(t => [t.id, t.name, t.type?.id ?? null, t.teammates.map(u => u.id), t.departments.map(u => u.id)]))
      .toEqual([["design", "Design", "department", ["eve", "dee", "bea"], ["ui"]], ["ops", "Ops", "department", [], []], ["ui", "UI", "department", ["cy"], []]]);
  });

  it("mixes a department's teammates and the departments as the layout orders them, with those under one parent in the organization's order, and a new one after the row it follows there", () => {
    const names = ["ada", "bea", "cy", "dan", "eve"];
    const organization = SampleData.organizationOf([
      new Department("design", "Design", "department", OrganizationParent.person, null, 0, "c", "u"),
      new Department("ui", "UI", "department", OrganizationParent.department("design"), null, 0, "c", "u"),
      new Department("ops", "Ops", "department", OrganizationParent.person, null, 1, "c", "u")
    ], [...["ada", "bea", "cy"].map((t, index) => new TeammatePlacement(t, OrganizationParent.department("design"), index)),
      new TeammatePlacement("dan", OrganizationParent.teammate("ada"), 0), new TeammatePlacement("eve", OrganizationParent.teammate("ada"), 1)]);
    const listed = (order: readonly string[]): readonly (readonly string[] | undefined)[] => {
      const layout = new ProjectsLayout().orderOrganizationRows("design", order).orderOrganizationRows(Resources.formatDepartmentsKey(organization.id), ["ops", "design", "gone"]);
      const { departments } = OrganizationExplorer.of(organization, names.map(t => TeammateFixture.plain(t, t)), layout);
      return [departments.map(t => t.id), departments.find(t => t.id === "design")?.teammates.map(t => t.id)];
    };

    expect(listed([])).toEqual([["design", "ops"], ["ada", "dan", "eve", "bea", "cy"]]);
    expect(listed(["ada", "bea", "dan", "cy", "eve"])).toEqual([["design", "ops"], ["ada", "bea", "dan", "cy", "eve"]]);
    expect(listed(["dan", "cy", "ada", "bea"])).toEqual([["design", "ops"], ["dan", "eve", "ada", "bea", "cy"]]);
  });
});
