/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { ApplicationRef } from "@angular/core";
import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { MethodName, Organization, OrganizationParent, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { DialogService, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { OrganizationDepartmentDialogComponent } from "../../../../src/app/components/organization-department-dialog/organization-department-dialog.component";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { OrganizationScope } from "../../../../src/app/services/organization-scope";
import { OrganizationStoreService } from "../../../../src/app/services/organization-store.service";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("OrganizationDepartmentDialogComponent", () => {
  const dialogName = "nol-teamrun-organization-department-dialog";
  let context: FakeWindowPartContext;

  const element = (): HTMLElement => {
    const found = [...document.querySelectorAll<HTMLElement>(dialogName)].at(-1);
    if (Object.isUndefined(found))
      throw new Error("No unit dialog is open.");
    return found;
  };
  const one = <T extends HTMLElement>(selector: string, root: ParentNode = element()): T => {
    const found = root.querySelector<T>(selector);
    if (Object.isNull(found))
      throw new Error(`The unit dialog shows no ${selector}.`);
    return found;
  };
  const settle = async (): Promise<void> => {
    await TestBed.inject(ApplicationRef).whenStable();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    await TestBed.inject(ApplicationRef).whenStable();
  };
  const save = (): HTMLButtonElement => one<HTMLButtonElement>(".nol-teamrun-save");
  const nameField = (): HTMLInputElement => one<HTMLInputElement>("input.nol-teamrun-department-name");
  const options = (): string[] => [...document.querySelectorAll<HTMLElement>(".nol-select-option")].map(t => t.textContent?.trim() ?? "");
  const chooseAsync = async (field: string, label: string): Promise<string[]> => {
    await userEvent.click(one(`${field} .nol-select-button`));
    await Wait.until(() => expect(options().length).toBeGreaterThan(0));
    const offered = options();
    const option = [...document.querySelectorAll<HTMLElement>(".nol-select-option")].find(t => t.textContent?.trim() === label);
    if (Object.isUndefined(option))
      throw new Error(`No option reads ${label}.`);
    await userEvent.click(option);
    await settle();
    return offered;
  };
  const open = async (shown: Organization, create: () => Promise<null> = () => Promise.resolve(null)): Promise<void> => {
    context = SampleData.createContext().answer(MethodName.OrganizationList, () => [shown.toJson()]).answer(MethodName.DepartmentCreate, () => create());
    new TeammateFixture(context);
    TestBed.configureTestingModule({});
    const store = ChatStoreService.of(context);
    const organizations = new OrganizationStoreService(context, new OrganizationScope());
    await Wait.until(() => expect([store.loaded(), organizations.organization().nodeTypes.length]).toEqual([true, shown.nodeTypes.length]));
    OrganizationDepartmentDialogComponent.open(TestBed.inject(DialogService), store, organizations, OrganizationParent.department("design"));
    await Wait.until(() => expect(document.querySelector(dialogName)).not.toBeNull());
    await settle();
  };
  const closedAsync = async (): Promise<void> => {
    await Wait.until(() => expect(document.querySelector(dialogName)).toBeNull());
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-backdrop")).toBeNull());
  };

  beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light));

  afterEach(() => {
    AppearanceFixture.reset();
    OrganizationStoreService.release(context);
    ChatStoreService.release(context);
  });

  it("creates a unit under its parent from its trimmed name, the first type and the leader chosen, offering the team by name, then closes", async () => {
    await open(SampleData.organizationOf([], []));
    const blank = [one(".nol-dialog-title").textContent?.trim(), save().disabled, one(".nol-teamrun-department-type .nol-select-value").textContent?.trim()];

    await userEvent.type(nameField(), "  Ops  ");
    await settle();
    const offered = await chooseAsync(".nol-teamrun-department-leader", "Bob");
    const named = save().disabled;
    save().click();
    await closedAsync();

    expect([blank, offered, named, context.parametersOf(MethodName.DepartmentCreate)]).toEqual([["New unit", true, "Department"],
      ["No leader", "Alice", "Bob", "Offline", "New teammate…"], false,
      { organizationId: "my-organization", name: "Ops", typeId: "department", parent: { kind: "Department", id: "design" }, leaderId: "bob" }]);
  });

  it("stays open saying why when the unit can't be created, and creates it without a leader when none is chosen", async () => {
    await open(SampleData.organizationOf([], []), () => Promise.reject(new RuntimeRequestException(FailureCode.Unavailable, "The runtime is busy.")));
    await userEvent.type(nameField(), "Ops");
    await settle();

    save().click();
    await Wait.until(() => expect(element().querySelector(".nol-teamrun-dialog-error")?.textContent?.trim()).toBe("The runtime is busy."));
    await settle();

    expect([save().disabled, context.parametersOf(MethodName.DepartmentCreate)]).toEqual([false,
      { organizationId: "my-organization", name: "Ops", typeId: "department", parent: { kind: "Department", id: "design" }, leaderId: null }]);
    one<HTMLButtonElement>(".nol-teamrun-cancel").click();
    await closedAsync();
  });

  it("asks for a type first when the organization has none, and can't create a unit until one is chosen", async () => {
    await open(new Organization(ProtocolResources.defaultOrganizationId, "My organization", null, 0, SampleData.timestamp, SampleData.timestamp, [], [], []));
    await Wait.until(() => expect(document.querySelector("nol-teamrun-organization-type-dialog")).not.toBeNull());
    await settle();
    const typeTitle = document.querySelector("nol-teamrun-organization-type-dialog .nol-dialog-title")?.textContent?.trim();
    document.querySelector<HTMLElement>("nol-teamrun-organization-type-dialog .nol-teamrun-cancel")?.click();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-organization-type-dialog")).toBeNull());
    await userEvent.type(nameField(), "Ops");
    await settle();

    expect([typeTitle, one(".nol-teamrun-department-type .nol-select-value").textContent?.trim(), save().disabled]).toEqual(["New type", "Choose a type", true]);
    one<HTMLButtonElement>(".nol-teamrun-cancel").click();
    await closedAsync();
  });

  it("goes back to the leader it had when New teammate is closed without making one", async () => {
    await open(SampleData.organizationOf([], []));
    await chooseAsync(".nol-teamrun-department-leader", "Alice");

    await chooseAsync(".nol-teamrun-department-leader", "New teammate…");
    await Wait.until(() => expect(document.querySelector("nol-teamrun-teammate-dialog")).not.toBeNull());
    await settle();
    document.querySelector<HTMLElement>("nol-teamrun-teammate-dialog .nol-teamrun-cancel")?.click();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-teammate-dialog")).toBeNull());
    await settle();

    expect(one(".nol-teamrun-department-leader .nol-select-value").textContent?.trim()).toBe("Alice");
    one<HTMLButtonElement>(".nol-teamrun-cancel").click();
    await closedAsync();
  });
});
