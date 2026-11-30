/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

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
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SelectChoice } from "../../../fixtures/select-choice.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("OrganizationTypeChoiceComponent", () => {
  const team = new NodeType("team", "Team", "groups", "teal", SampleData.timestamp, SampleData.timestamp);
  const squad = new NodeType("squad", "Squad", "apartment", null, SampleData.timestamp, SampleData.timestamp);
  const design = new Department("design", "Design", "department", OrganizationParent.person, null, 0, "c", "u");
  const organization = new Organization(ProtocolResources.defaultOrganizationId, "My organization", null, 0, SampleData.timestamp, SampleData.timestamp,
    [SampleData.departmentType, team], [design], []);
  const typeDialog = "nol-teamrun-organization-type-dialog";
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<OrganizationTypeChoiceComponent>;
  let root: HTMLElement;

  beforeEach(async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    context = SampleData.createContext().answer(MethodName.OrganizationList, () => [organization.toJson()])
      .answer(MethodName.DepartmentUpdate, () => design.toJson()).answer(MethodName.NodeTypeCreate, () => squad.toJson());
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, OrganizationStoreService.provider] });
    fixture = TestBed.createComponent(OrganizationTypeChoiceComponent);
    fixture.componentRef.setInput("department", design);
    fixture.autoDetectChanges();
    root = PartReads.elementOf(fixture.nativeElement);
    await Wait.until(() => expect(context.count(MethodName.OrganizationList)).toBe(1));
    await Wait.until(() => expect(PartReads.text(root, ".nol-select-value")).toBe("Department"));
  });

  afterEach(() => {
    AppearanceFixture.reset();
    OrganizationStoreService.release(context);
  });

  it("shows its unit's type among the organization's types and New type, and sets the type chosen", async () => {
    const offered = await SelectChoice.chooseAsync(PartReads.one(root, ".nol-select-button"), "Team");
    await Wait.until(() => expect(context.count(MethodName.DepartmentUpdate)).toBe(1));

    expect([offered, context.parametersOf(MethodName.DepartmentUpdate)]).toEqual([["Department", "Team", "New type…"],
      { organizationId: "my-organization", departmentId: "design", typeId: "team" }]);
  });

  it("opens New type from New type, and sets the type made there", async () => {
    await SelectChoice.chooseAsync(PartReads.one(root, ".nol-select-button"), "New type…");
    await Wait.until(() => expect(PartReads.text(document, `${typeDialog} .nol-dialog-title`)).toBeTruthy());
    await userEvent.type(PartReads.one(document, `${typeDialog} input.nol-teamrun-type-name`), "Squad");
    await Wait.until(() => expect(PartReads.buttonOf(PartReads.one(document, `${typeDialog} .nol-teamrun-save`)).disabled).toBe(false));
    PartReads.one(document, `${typeDialog} .nol-teamrun-save`).click();
    await Wait.until(() => expect(context.count(MethodName.DepartmentUpdate)).toBe(1));

    expect(context.parametersOf(MethodName.DepartmentUpdate)).toEqual({ organizationId: "my-organization", departmentId: "design", typeId: "squad" });
  });
});
