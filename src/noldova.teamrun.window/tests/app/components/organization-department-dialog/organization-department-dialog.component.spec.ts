/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { MethodName, Organization, OrganizationParent, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { OrganizationDepartmentDialogPart } from "../../../fixtures/organization-department-dialog-part.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SelectChoice } from "../../../fixtures/select-choice.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("OrganizationDepartmentDialogComponent", () => {
  let part: OrganizationDepartmentDialogPart;

  beforeAll(() => EmulatedMediaFixture.emulateAsync("prefers-reduced-motion", "reduce"));

  afterAll(() => EmulatedMediaFixture.resetAsync());

  beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light));

  afterEach(() => {
    AppearanceFixture.reset();
    part.release();
  });

  it("creates a unit under its parent from its trimmed name, the first type and the leader chosen, offering the team by name, then closes", async () => {
    part = await OrganizationDepartmentDialogPart.openAsync(SampleData.organizationOf([], []));
    const blank = [part.text(".nol-dialog-title"), part.save.disabled, part.text(".nol-teamrun-department-type .nol-select-value")];

    await userEvent.type(part.nameField, "  Ops  ");
    await Wait.until(() => expect(part.save.disabled).toBe(false));
    const offered = await SelectChoice.chooseAsync(part.one(".nol-teamrun-department-leader .nol-select-button"), "Bob");
    await Wait.until(() => expect(part.text(".nol-teamrun-department-leader .nol-select-value")).toBe("Bob"));
    part.save.click();
    await part.closedAsync();

    expect([blank, offered, part.context.parametersOf(MethodName.DepartmentCreate)]).toEqual([["New unit", true, "Department"],
      ["No leader", "Alice", "Bob", "Offline", "New teammate…"],
      { organizationId: "my-organization", name: "Ops", typeId: "department", parent: { kind: "Department", id: "design" }, leaderId: "bob" }]);
  });

  it("stays open saying why when the unit can't be created, and creates it without a leader when none is chosen", async () => {
    part = await OrganizationDepartmentDialogPart.openAsync(SampleData.organizationOf([], []),
      () => Promise.reject(new RuntimeRequestException(FailureCode.Unavailable, "The runtime is busy.")));
    await userEvent.type(part.nameField, "Ops");
    await Wait.until(() => expect(part.save.disabled).toBe(false));

    part.save.click();
    await Wait.until(() => expect(part.text(".nol-teamrun-dialog-error")).toBe("The runtime is busy."));
    await Wait.until(() => expect(part.save.disabled).toBe(false));

    expect(part.context.parametersOf(MethodName.DepartmentCreate)).toEqual(
      { organizationId: "my-organization", name: "Ops", typeId: "department", parent: { kind: "Department", id: "design" }, leaderId: null });
    await part.cancelAsync();
  });

  it("opens without the error an earlier action left, such as a refused move", async () => {
    let earlier: string | null = null;

    part = await OrganizationDepartmentDialogPart.openAsync(SampleData.organizationOf([], []), undefined, async (context, organizations) => {
      context.fail(MethodName.DepartmentMove, "A unit can't stand below itself.");
      await organizations.moveDepartment("design", OrganizationParent.person);
      earlier = organizations.actionError();
    });

    expect([earlier, part.text(".nol-teamrun-dialog-error")]).toEqual(["A unit can't stand below itself.", undefined]);
    await part.cancelAsync();
  });

  it("asks for a type first when the organization has none, and can't create a unit until one is chosen", async () => {
    part = await OrganizationDepartmentDialogPart.openAsync(new Organization(ProtocolResources.defaultOrganizationId, "My organization", null, 0, SampleData.timestamp,
      SampleData.timestamp, [], [], []));
    await Wait.until(() => expect(PartReads.text(document, "nol-teamrun-organization-type-dialog .nol-dialog-title")).toBeTruthy());
    const typeTitle = PartReads.text(document, "nol-teamrun-organization-type-dialog .nol-dialog-title");
    const leaving = ["type", "department"].map(t => PartReads.text(document, `nol-teamrun-organization-${t}-dialog .nol-teamrun-cancel`));
    PartReads.one(document, "nol-teamrun-organization-type-dialog .nol-teamrun-cancel").click();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-organization-type-dialog")).toBeNull());
    await userEvent.type(part.nameField, "Ops");
    await Wait.until(() => expect(part.name).toBe("Ops"));

    expect(leaving).toEqual(["Cancel", "Cancel"]);
    expect([typeTitle, part.text(".nol-teamrun-department-type .nol-select-value"), part.save.disabled]).toEqual(["New type", "Choose a type", true]);
    await part.cancelAsync();
  });

  it("goes back to the leader it had when New teammate is closed without making one", async () => {
    part = await OrganizationDepartmentDialogPart.openAsync(SampleData.organizationOf([], []));
    await SelectChoice.chooseAsync(part.one(".nol-teamrun-department-leader .nol-select-button"), "Alice");
    await Wait.until(() => expect(part.text(".nol-teamrun-department-leader .nol-select-value")).toBe("Alice"));

    await SelectChoice.chooseAsync(part.one(".nol-teamrun-department-leader .nol-select-button"), "New teammate…");
    await Wait.until(() => expect(PartReads.text(document, "nol-teamrun-teammate-dialog .nol-dialog-title")).toBeTruthy());
    PartReads.one(document, "nol-teamrun-teammate-dialog .nol-teamrun-cancel").click();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-teammate-dialog")).toBeNull());

    await Wait.until(() => expect(part.text(".nol-teamrun-department-leader .nol-select-value")).toBe("Alice"));
    await part.cancelAsync();
  });
});
