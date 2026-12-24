/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Department, OrganizationParent, TeammatePlacement } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { Resources } from "../../../../src/resources";
import { CutTooltip } from "../../../fixtures/cut-tooltip.fixture";
import { OrganizationDepartmentPart } from "../../../fixtures/organization-department-part.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("OrganizationDepartmentComponent", () => {
  const organization = SampleData.organizationOf([
    new Department("design", "Design", "department", OrganizationParent.person, "alice", 0, "c", "u"),
    new Department("ui", "UI", "department", OrganizationParent.department("design"), "reviewer", 0, "c", "u")
  ], [new TeammatePlacement("alice", OrganizationParent.department("design"), 0), new TeammatePlacement("bob", OrganizationParent.department("design"), 1),
    new TeammatePlacement("reviewer", OrganizationParent.department("ui"), 0), new TeammatePlacement("offline", OrganizationParent.person, 0)]);
  let part: OrganizationDepartmentPart;

  beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light));

  afterEach(() => {
    AppearanceFixture.reset();
    part.release();
  });

  it("shows its unit's name to message it, its count and its people's statuses, then its leader and the units nested in it", async () => {
    part = await OrganizationDepartmentPart.unitAsync(organization, "design", false);
    const shown = [part.one(":scope > .department button.department-name").getAttribute("aria-label"), part.texts(":scope > .department .department-count"),
      part.texts(":scope > .department .department-summary"), part.one(":scope > nol-teamrun-organization-card.leader").getAttribute("aria-label"),
      part.texts(":scope > .kids .department-name"), part.root.querySelector(":scope > .adds")];

    part.one(":scope > .department button.department-name").click();

    expect([shown, part.chosen]).toEqual([["Message Design", ["2"], ["2 idle"], "Alice", ["UI"], null], ["Department:design"]]);
  });

  it("is a 15rem unit with its name before its count on one row, and its nested units below it", async () => {
    part = await OrganizationDepartmentPart.unitAsync(organization, "design", false);
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    const unit = part.one(":scope > .department").getBoundingClientRect();
    const name = part.one(":scope > .department button.department-name").getBoundingClientRect();
    const count = part.one(":scope > .department .department-count").getBoundingClientRect();
    const nested = part.one(":scope > .kids .department").getBoundingClientRect();

    AppearanceFixture.expectPixels(unit.width, 15 * rem);
    AppearanceFixture.expectPixels(nested.width, 15 * rem);
    expect([name.left >= unit.left, name.right <= count.left, count.right <= unit.right, count.top < name.bottom && name.top < count.bottom,
      nested.top >= unit.bottom]).toEqual([true, true, true, true, true]);
  });

  it("hides its leader and nested units when collapsed, saying how many people it hides, and shows them again", async () => {
    part = await OrganizationDepartmentPart.unitAsync(organization, "design", false);
    const states = [part.collapsing];

    part.toggle.click();
    await Wait.until(() => expect(part.toggle.getAttribute("aria-expanded")).toBe("false"));
    states.push(part.collapsing);
    part.toggle.click();
    await Wait.until(() => expect(part.toggle.getAttribute("aria-expanded")).toBe("true"));
    states.push(part.collapsing);

    expect(states).toEqual([["true", "Hide Design's members", 2, []], ["false", "Show Design's members", 0, ["3 members hidden"]],
      ["true", "Hide Design's members", 2, []]]);
  });

  it("joins each member of a unit wider than one row to it: a drop to its row's bus, a rail on the left from bus to bus, after a collapse too", async () => {
    const crowd = ["dev1", "dev2", "dev3", "dev4", "dev5", "dev6"];
    const wide = SampleData.organizationOf([new Department("development", "Development", "department", OrganizationParent.person, "alice", 0, "c", "u")],
      ["alice", "bob", "reviewer", "offline", ...crowd].map((t, u) => new TeammatePlacement(t, OrganizationParent.department("development"), u)));
    part = await OrganizationDepartmentPart.crowdedAsync(wide, "development", crowd.map(t => TeammateFixture.plain(t, t.toUpperCase())));
    const lines = [part.memberLines];

    part.toggle.click();
    await Wait.until(() => expect(part.toggle.getAttribute("aria-expanded")).toBe("false"));
    part.toggle.click();
    await Wait.until(() => expect(part.toggle.getAttribute("aria-expanded")).toBe("true"));
    lines.push(part.memberLines);

    expect(lines).toEqual([[9, ["block", "block", "block"], [true, true], ["solid", "solid"], 1],
      [9, ["block", "block", "block"], [true, true], ["solid", "solid"], 1]]);
  });

  it("while editing, names its unit as text, selects it from its Edit button outlined around it, and offers to add a teammate or a unit", async () => {
    part = await OrganizationDepartmentPart.unitAsync(organization, "design", true);
    const edit = part.one(":scope > .department .edit-unit");
    const before = [part.texts(":scope > .department span.department-name"), part.root.querySelectorAll(":scope > .department button.department-name").length,
      edit.getAttribute("aria-label"), edit.getAttribute("aria-pressed"), part.root.querySelectorAll(":scope > .department.selected").length];

    edit.click();
    await Wait.until(() => expect(part.root.querySelectorAll(":scope > .department.selected").length).toBe(1));
    const look = getComputedStyle(part.one(":scope > .department"));

    expect(before).toEqual([["Design"], 0, "Edit Design", "false", 0]);
    expect([edit.getAttribute("aria-pressed"), look.outlineStyle, Number.parseFloat(look.outlineWidth) > 0, PartReads.labelsOf(part.root, ":scope > .adds button")])
      .toEqual(["true", "solid", true, [Resources.organizationAddTeammate, Resources.organizationAddDepartment]]);
  });

  it("opens New unit under its unit from Add unit", async () => {
    part = await OrganizationDepartmentPart.unitAsync(organization, "design", true);

    part.one(":scope > .adds .add-sub-department").click();
    await Wait.until(() => expect(PartReads.text(document, "nol-teamrun-organization-department-dialog .nol-dialog-title")).toBeTruthy());
    const title = PartReads.text(document, "nol-teamrun-organization-department-dialog .nol-dialog-title");
    PartReads.one(document, "nol-teamrun-organization-department-dialog .nol-teamrun-cancel").click();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-organization-department-dialog")).toBeNull());

    expect(title).toBe(Resources.organizationNewDepartment);
  });

  it("shows a teammate who reports to you as their own card, with no unit row", async () => {
    part = await OrganizationDepartmentPart.reportAsync(organization, "offline");

    expect([part.one(":scope > nol-teamrun-organization-card.self").getAttribute("aria-label"), part.root.querySelectorAll(":scope > .department").length])
      .toEqual(["Offline", 0]);
  });

  it.each([false, true])("shows a unit's cut name whole in a tooltip, while editing %s", async editing => {
    part = await OrganizationDepartmentPart.unitAsync(organization, "design", editing);

    expect(CutTooltip.of(part.one(":scope > .department .department-name"))).toBe("Design");
  });
});
