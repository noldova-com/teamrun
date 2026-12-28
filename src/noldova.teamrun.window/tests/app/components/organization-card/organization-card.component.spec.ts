/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Department, EventName, MethodName, OrganizationParent, TeammatePlacement } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { OrganizationCardPart } from "../../../fixtures/organization-card-part.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SelectChoice } from "../../../fixtures/select-choice.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("OrganizationCardComponent", () => {
  const design = new Department("design", "Design", "department", OrganizationParent.person, null, 0, "c", "u");
  const organization = SampleData.organizationOf([design, new Department("build", "Build", "department", OrganizationParent.person, null, 1, "c", "u")],
    [new TeammatePlacement("alice", OrganizationParent.department("design"), 0)]);
  let part: OrganizationCardPart;

  beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light));

  afterEach(() => {
    AppearanceFixture.reset();
    part.release();
  });

  it("shows its teammate's name to message them, role, model and effort, and that nothing runs with an icon in the icon color, with no edit controls", async () => {
    part = await OrganizationCardPart.createAsync(organization, design, false);
    const shown = [part.one("button.name").getAttribute("aria-label"), part.text(".role"), part.text(".model"), part.text(".now-text"),
      part.root.querySelector(".now-for"), part.root.querySelectorAll(".remove, .remove-from-organization, .move").length];

    part.one("button.name").click();

    expect(getComputedStyle(part.one(".now-icon")).color).toBe(AppearanceFixture.readColor(FixtureTheme.theme, ThemeMode.Light, "icon-color"));
    expect([shown, part.messages]).toEqual([["Message Alice", "Review", "gpt-5 · high", "Nothing running", null, 0], 1]);
  });

  it("is 15rem wide, with its name inside it before its menu button", async () => {
    part = await OrganizationCardPart.createAsync(organization, design, false);
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    const card = part.root.getBoundingClientRect();
    const name = part.one("button.name").getBoundingClientRect();
    const menu = part.one(".tune").getBoundingClientRect();

    AppearanceFixture.expectPixels(card.width, 15 * rem);
    expect([name.left >= card.left, name.right <= menu.left, menu.right <= card.right, name.width > 0]).toEqual([true, true, true, true]);
  });

  it("says a reply runs, for how long, ticking with the clock", async () => {
    part = await OrganizationCardPart.createAsync(organization, design, false);

    part.context.emit(EventName.MessageCreated, part.replyStartedAt(part.clock.now() - 30 * 1000).toJson());
    await Wait.until(() => expect(part.text(".now-for")).toBe("30 s"));
    part.clock.advance(60 * 1000);
    await Wait.until(() => expect(part.text(".now-for")).toBe("1 min"));

    expect(part.text(".now-text")).toBe("Replying");
  });

  it("while editing, names its teammate as text and moves them out of the unit once that is confirmed", async () => {
    part = await OrganizationCardPart.createAsync(organization, design, true);
    const shown = [part.text(".name.plain"), part.root.querySelectorAll("button.name").length, part.one(".remove").getAttribute("aria-label")];

    const confirmed = await part.confirmAsync(".remove");
    await Wait.until(() => expect(part.context.count(MethodName.DepartmentMemberSet)).toBe(1));

    expect([shown, confirmed, part.context.parametersOf(MethodName.DepartmentMemberSet)]).toEqual([["Alice", 0, "Move Alice out of Design"],
      ["Move out of unit", "Move out"], { organizationId: "my-organization", teammateId: "alice", departmentId: null }]);
  });

  it("while editing, keeps its name and every edit control inside its 15rem", async () => {
    part = await OrganizationCardPart.createAsync(organization, design, true);
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    const card = part.root.getBoundingClientRect();
    const name = part.one(".name.plain").getBoundingClientRect();
    const controls = [".remove", ".remove-from-organization", ".tune"].map(t => part.one(t).getBoundingClientRect());

    AppearanceFixture.expectPixels(card.width, 15 * rem);
    expect([name.right <= Math.min(...controls.map(t => t.left)), controls.every(t => t.left >= card.left && t.right <= card.right),
      controls.every((t, u) => u === 0 || t.left >= (controls[u - 1]?.right ?? card.right))]).toEqual([true, true, true]);
  });

  it("while editing, removes its teammate from the organization once that is confirmed", async () => {
    part = await OrganizationCardPart.createAsync(organization, design, true);
    const label = part.one(".remove-from-organization").getAttribute("aria-label");

    const confirmed = await part.confirmAsync(".remove-from-organization");
    await Wait.until(() => expect(part.context.count(MethodName.TeammatePlace)).toBe(1));

    expect([label, confirmed, part.context.parametersOf(MethodName.TeammatePlace)])
      .toEqual(["Remove Alice from the organization", ["Remove teammate", "Remove"],
      { organizationId: "my-organization", teammateId: "alice", parent: null, order: Number.MAX_SAFE_INTEGER }]);
  });

  it("while editing, shows whom its teammate reports to, its label before the choice inside the card, and places them under the unit chosen there", async () => {
    part = await OrganizationCardPart.createAsync(organization, design, true);
    const card = part.root.getBoundingClientRect();
    const label = part.one(".move-label").getBoundingClientRect();
    const choice = part.one(".move-choice").getBoundingClientRect();
    const before = [part.text(".move-choice .nol-select-value"), part.one(".move-choice .nol-select-button").getAttribute("aria-label"),
      label.left >= card.left, label.right <= choice.left, choice.right <= card.right, choice.width > label.width];

    await SelectChoice.chooseAsync(part.one(".move-choice .nol-select-button"), "Build (Department)");
    await Wait.until(() => expect(part.context.count(MethodName.TeammatePlace)).toBe(1));

    expect([before, part.context.parametersOf(MethodName.TeammatePlace)]).toEqual([["Design (Department)", "Who Alice reports to, Design (Department)",
      true, true, true, true], { organizationId: "my-organization", teammateId: "alice", parent: { kind: "Department", id: "build" }, order: Number.MAX_SAFE_INTEGER }]);
  });
});
