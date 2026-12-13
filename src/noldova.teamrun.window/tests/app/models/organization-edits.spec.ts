/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { Department, NodeType, OrganizationParent } from "@noldova/teamrun.protocol";

import { OrganizationEdits } from "../../../src/app/models/organization-edits";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("OrganizationEdits", () => {
  it("offers a type's color with the type's icon, the usual type icon for a colored type without one, and nothing without a type", () => {
    const typed = (icon: string | null, color: string | null): NodeType =>
      new NodeType("team", "Team", icon, color, SampleData.timestamp, SampleData.timestamp);

    const offered = [typed("groups", "teal"), typed(null, "teal"), typed("zz_unknown", null)].map(t => OrganizationEdits.inheritedColorOf(t))
      .map(t => [t?.label, t?.color, t?.icon]);

    expect([offered, OrganizationEdits.inheritedColorOf(null)]).toEqual([[["Team's color", "teal", "groups"], ["Team's color", "teal", "category"],
      ["Team's color", null, null]], null]);
  });

  const renamed = async (typed: string, isAccepted: boolean): Promise<[string, readonly string[]]> => {
    const field = document.createElement("input");
    const asked: string[] = [];
    field.value = typed;
    const event = new Event("change");
    Object.defineProperty(event, "target", { value: field });
    await OrganizationEdits.renameAsync(event, "Ops", async name => {
      asked.push(name);
      return isAccepted;
    });
    return [field.value, asked];
  };

  it("renames to the trimmed name and keeps it once the rename is accepted", async () => {
    expect(await renamed("  Build  ", true)).toEqual(["  Build  ", ["Build"]]);
  });

  it("puts the stored name back on an emptied or refused rename", async () => {
    expect([await renamed("   ", true), await renamed("Build", false)]).toEqual([["Ops", []], ["Ops", ["Build"]]]);
  });

  it("asks nothing for the stored name or for another element's event", async () => {
    const asked: string[] = [];
    const event = new Event("change");
    Object.defineProperty(event, "target", { value: document.createElement("div") });
    await OrganizationEdits.renameAsync(event, "Ops", async name => {
      asked.push(name);
      return true;
    });

    expect([await renamed(" Ops ", true), asked]).toEqual([[" Ops ", []], []]);
  });

  it("titles a unit's delete with the unit's own name, never its type's, and says where what it held goes", () => {
    const devs = new Department("devs", "DEVS", "departments", OrganizationParent.department("build"), null, 0, "c", "u");
    const request = OrganizationEdits.deleteRequest(devs, [{ id: "build", name: "Build" }]);

    expect([request.title, request.text, request.danger]).toEqual(["Delete DEVS", "Delete DEVS? Its units and members move to Build.", true]);
  });
});
