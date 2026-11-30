/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { ApplicationRef } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { Department, MethodName, NodeType, Organization, OrganizationParent, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { OrganizationTypeChoiceComponent } from "../../../../src/app/components/organization-type-choice/organization-type-choice.component";
import { OrganizationStoreService } from "../../../../src/app/services/organization-store.service";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("OrganizationTypeChoiceComponent", () => {
  const team = new NodeType("team", "Team", "groups", "teal", SampleData.timestamp, SampleData.timestamp);
  const squad = new NodeType("squad", "Squad", "apartment", null, SampleData.timestamp, SampleData.timestamp);
  const design = new Department("design", "Design", "department", OrganizationParent.person, null, 0, "c", "u");
  const organization = new Organization(ProtocolResources.defaultOrganizationId, "My organization", null, 0, SampleData.timestamp, SampleData.timestamp,
    [SampleData.departmentType, team], [design], []);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<OrganizationTypeChoiceComponent>;

  const root = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const settle = async (): Promise<void> => {
    await TestBed.inject(ApplicationRef).whenStable();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    await TestBed.inject(ApplicationRef).whenStable();
  };
  const options = (): string[] => [...document.querySelectorAll<HTMLElement>(".nol-select-option")].map(t => t.textContent?.trim() ?? "");
  const chooseAsync = async (label: string): Promise<string[]> => {
    await userEvent.click(Required.of(root().querySelector<HTMLElement>(".nol-select-button")));
    await Wait.until(() => expect(options().length).toBeGreaterThan(0));
    const offered = options();
    await userEvent.click(Required.of([...document.querySelectorAll<HTMLElement>(".nol-select-option")].find(t => t.textContent?.trim() === label)));
    await settle();
    return offered;
  };

  beforeEach(async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    context = SampleData.createContext().answer(MethodName.OrganizationList, () => [organization.toJson()])
      .answer(MethodName.DepartmentUpdate, () => design.toJson()).answer(MethodName.NodeTypeCreate, () => squad.toJson());
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, OrganizationStoreService.provider] });
    fixture = TestBed.createComponent(OrganizationTypeChoiceComponent);
    fixture.componentRef.setInput("department", design);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(context.count(MethodName.OrganizationList)).toBe(1));
    await settle();
  });

  afterEach(() => {
    AppearanceFixture.reset();
    OrganizationStoreService.release(context);
  });

  it("shows its unit's type among the organization's types and New type, and sets the type chosen", async () => {
    const shown = root().querySelector(".nol-select-value")?.textContent?.trim();

    const offered = await chooseAsync("Team");
    await Wait.until(() => expect(context.count(MethodName.DepartmentUpdate)).toBe(1));

    expect([shown, offered, context.parametersOf(MethodName.DepartmentUpdate)]).toEqual(["Department", ["Department", "Team", "New type…"],
      { organizationId: "my-organization", departmentId: "design", typeId: "team" }]);
  });

  it("opens New type from New type, and sets the type made there", async () => {
    await chooseAsync("New type…");
    await Wait.until(() => expect(document.querySelector("nol-teamrun-organization-type-dialog input.nol-teamrun-type-name")).not.toBeNull());
    await settle();
    const dialog = Required.of(document.querySelector<HTMLElement>("nol-teamrun-organization-type-dialog"));
    await userEvent.type(Required.of(dialog.querySelector<HTMLElement>("input.nol-teamrun-type-name")), "Squad");
    await settle();
    dialog.querySelector<HTMLElement>(".nol-teamrun-save")?.click();
    await Wait.until(() => expect(context.count(MethodName.DepartmentUpdate)).toBe(1));

    expect(context.parametersOf(MethodName.DepartmentUpdate)).toEqual({ organizationId: "my-organization", departmentId: "design", typeId: "squad" });
  });
});
