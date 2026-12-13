/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Harness, Teammate } from "@noldova/teamrun.protocol";

import { OrganizationExplorerDepartment } from "../../../src/app/models/organization-explorer-department";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("OrganizationExplorerDepartment", () => {
  it("keeps the department's id, path, type, which may be missing, color, which may be none, and teammates", () => {
    const ada = new Teammate("ada", "Ada", null, "a1", Harness.Provider, null, null, "t", "t");
    const typed = new OrganizationExplorerDepartment("ui", "Design › UI", SampleData.departmentType, "teal", [ada]);
    const untyped = new OrganizationExplorerDepartment("ops", "Ops", null, null, []);

    expect([typed, untyped].map(t => [t.id, t.path, t.type, t.color, t.teammates]))
      .toEqual([["ui", "Design › UI", SampleData.departmentType, "teal", [ada]], ["ops", "Ops", null, null, []]]);
  });
});
