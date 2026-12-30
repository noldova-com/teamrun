/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Harness, OrganizationParent, Teammate } from "@noldova/teamrun.protocol";

import { OrganizationExplorerDepartment } from "../../../src/app/models/organization-explorer-department";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("OrganizationExplorerDepartment", () => {
  it("keeps the unit's id, name, type, which may be missing, color, which may be none, teammates and units, and lists all of them at any depth", () => {
    const ada = new Teammate("ada", "Ada", null, "a1", Harness.Provider, null, null, "t", "t");
    const typed = new OrganizationExplorerDepartment("ui", "UI", SampleData.departmentType, "teal", [ada], []);
    const untyped = new OrganizationExplorerDepartment("ops", "Ops", null, null, [], [typed]);

    expect([typed, untyped].map(t => [t.id, t.key, t.name, t.type, t.color, t.teammates, t.departments, t.parent, t.everyTeammate, t.everyDepartmentId]))
      .toEqual([["ui", "ui", "UI", SampleData.departmentType, "teal", [ada], [], OrganizationParent.department("ui"), [ada], ["ui"]],
        ["ops", "ops", "Ops", null, null, [], [typed], OrganizationParent.department("ops"), [ada], ["ops", "ui"]]]);
  });
});
