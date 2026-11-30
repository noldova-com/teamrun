/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Department, Harness, OrganizationParent, OrganizationTarget, Teammate, TeammatePlacement } from "@noldova/teamrun.protocol";

import { OrganizationTargetChoice } from "../../../src/app/models/organization-target-choice";
import { OrganizationNode } from "../../../src/app/models/organization.node";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("OrganizationTargetChoice", () => {
  const teammate = (id: string, name: string): Teammate => new Teammate(id, name, null, "a1", Harness.Provider, null, null, "t", "t");

  it("offers the leaders, everyone, each direct report, then each department with its leader, its members and its nested departments", () => {
    const [ada, bea, cy, dee] = [teammate("ada", "Ada"), teammate("bea", "Bea"), teammate("cy", "Cy"), teammate("dee", "Dee")];
    const organization = SampleData.organizationOf([
      new Department("design", "Design", "department", OrganizationParent.person, "bea", 0, "c", "u"),
      new Department("ui", "UI", "department", OrganizationParent.department("design"), null, 0, "c", "u")
    ], [new TeammatePlacement("bea", OrganizationParent.department("design"), 0), new TeammatePlacement("cy", OrganizationParent.department("design"), 1),
      new TeammatePlacement("dee", OrganizationParent.department("ui"), 0)]);

    const choices = OrganizationTargetChoice.of(OrganizationNode.treeOf(organization, [ada, bea, cy, dee]).departments, [ada]);

    expect(choices.map(t => [t.key, t.label])).toEqual([
      ["Leaders:", "All leaders and your direct reports"], ["Everyone:", "Everyone"], ["Teammate:ada", "Ada"],
      ["Department:design", "Design (Department)"], ["Teammate:bea", "Bea (leads Design)"], ["Teammate:cy", "Cy"],
      ["Department:ui", "UI (Department)"], ["Teammate:dee", "Dee"]
    ]);
  });

  it("keeps the target it offers with its key", () => {
    const choice = new OrganizationTargetChoice(OrganizationTarget.department("design"), "Design");

    expect([choice.key, choice.target.equals(OrganizationTarget.department("design")), choice.label]).toEqual(["Department:design", true, "Design"]);
  });
});
