/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { Department, MethodName, type Organization, OrganizationParent, type OrganizationTarget, TeammatePlacement } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { OrganizationDepartmentComponent } from "../../../../src/app/components/organization-department/organization-department.component";
import { OrganizationNode } from "../../../../src/app/models/organization.node";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { OrganizationLayoutService } from "../../../../src/app/services/organization-layout.service";
import { OrganizationStoreService } from "../../../../src/app/services/organization-store.service";
import { TeammateStatusStoreService } from "../../../../src/app/services/teammate-status-store.service";
import { Resources } from "../../../../src/resources";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("OrganizationDepartmentComponent", () => {
  const organization = SampleData.organizationOf([
    new Department("design", "Design", "department", OrganizationParent.person, "alice", 0, "c", "u"),
    new Department("ui", "UI", "department", OrganizationParent.department("design"), "reviewer", 0, "c", "u")
  ], [new TeammatePlacement("alice", OrganizationParent.department("design"), 0), new TeammatePlacement("bob", OrganizationParent.department("design"), 1),
    new TeammatePlacement("reviewer", OrganizationParent.department("ui"), 0), new TeammatePlacement("offline", OrganizationParent.person, 0)]);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<OrganizationDepartmentComponent>;
  let chosen: string[];

  const root = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const one = (selector: string): HTMLElement => Required.of(root().querySelector<HTMLElement>(selector));
  const texts = (selector: string): string[] => [...root().querySelectorAll<HTMLElement>(selector)].map(t => t.textContent?.trim() ?? "");
  const labels = (selector: string): string[] => [...root().querySelectorAll<HTMLElement>(selector)]
    .map(t => (t.textContent ?? "").replace(t.querySelector(".material-symbols-rounded")?.textContent ?? "", "").trim());
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    await fixture.whenStable();
  };
  const create = async (pick: (tree: OrganizationNode) => OrganizationNode | undefined, editing: boolean = false,
    shown: Organization = organization): Promise<void> => {
    context = SampleData.createContext().answer(MethodName.OrganizationList, () => [shown.toJson()]).answer(MethodName.OrganizationLayoutSave, () => null);
    const data = new TeammateFixture(context);
    data.teammates.push(data.reviewer);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: WindowPartTokens.shown, useValue: signal(true).asReadonly() }, { provide: WindowPartTokens.activeDocument, useValue: signal(true).asReadonly() }] });
    fixture = TestBed.createComponent(OrganizationDepartmentComponent);
    fixture.componentRef.setInput("node", Required.of(pick(OrganizationNode.treeOf(shown, data.teammates))));
    fixture.componentRef.setInput("editing", editing);
    chosen = [];
    fixture.componentInstance.chosen.subscribe((t: OrganizationTarget) => chosen.push(`${t.kind}:${t.id ?? ""}`));
    fixture.autoDetectChanges();
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    await Wait.until(() => expect(context.count(MethodName.OrganizationLayoutRead)).toBe(1));
    await settle();
  };
  const design = (tree: OrganizationNode): OrganizationNode | undefined => tree.departments.find(t => t.id === "design");

  beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light));

  afterEach(() => {
    AppearanceFixture.reset();
    TeammateStatusStoreService.release(context);
    OrganizationLayoutService.release(context);
    OrganizationStoreService.release(context);
    ChatStoreService.release(context);
  });

  it("shows its unit's name to message it, its count and its people's statuses, then its leader and the units nested in it", async () => {
    await create(design);
    const shown = [one(":scope > .department button.department-name").getAttribute("aria-label"), texts(":scope > .department .department-count"),
      texts(":scope > .department .department-summary"), one(":scope > nol-teamrun-organization-card.leader").getAttribute("aria-label"),
      texts(":scope > .kids .department-name"), root().querySelector(":scope > .adds")];

    one(":scope > .department button.department-name").click();

    expect([shown, chosen]).toEqual([["Message Design", ["2"], ["2 idle"], "Alice", ["UI"], null], ["Department:design"]]);
  });

  it("hides its leader and nested units when collapsed, saying how many people it hides, and shows them again", async () => {
    await create(design);
    const toggle = (): HTMLElement => one(":scope > .department .department-toggle");
    const state = (): unknown[] => [toggle().getAttribute("aria-expanded"), toggle().getAttribute("aria-label"),
      root().querySelectorAll(":scope > nol-teamrun-organization-card.leader, :scope > .kids").length, texts(":scope > .hidden")];
    const states = [state()];

    toggle().click();
    await settle();
    states.push(state());
    toggle().click();
    await settle();
    states.push(state());

    expect(states).toEqual([["true", "Hide Design's members", 2, []], ["false", "Show Design's members", 0, ["3 members hidden"]],
      ["true", "Hide Design's members", 2, []]]);
  });

  it("while editing, names its unit as text, selects it from its Edit button outlined around it, and offers to add a teammate or a unit", async () => {
    await create(design, true);
    const edit = one(":scope > .department .edit-unit");
    const before = [texts(":scope > .department span.department-name"), root().querySelectorAll(":scope > .department button.department-name").length,
      edit.getAttribute("aria-label"), edit.getAttribute("aria-pressed"), root().querySelectorAll(":scope > .department.selected").length];

    edit.click();
    await settle();
    const look = getComputedStyle(one(":scope > .department"));

    expect(before).toEqual([["Design"], 0, "Edit Design", "false", 0]);
    expect([edit.getAttribute("aria-pressed"), root().querySelectorAll(":scope > .department.selected").length, look.outlineStyle,
      Number.parseFloat(look.outlineWidth) > 0, labels(":scope > .adds button")]).toEqual(["true", 1, "solid", true,
      [Resources.organizationAddTeammate, Resources.organizationAddDepartment]]);
  });

  it("opens New unit under its unit from Add unit", async () => {
    await create(design, true);

    one(":scope > .adds .add-sub-department").click();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-organization-department-dialog")).not.toBeNull());
    const dialog = Required.of(document.querySelector<HTMLElement>("nol-teamrun-organization-department-dialog"));
    await Wait.until(() => expect(dialog.querySelector(".nol-dialog-title")?.textContent?.trim()).toBeTruthy());
    const title = dialog.querySelector(".nol-dialog-title")?.textContent?.trim();
    dialog.querySelector<HTMLElement>(".nol-teamrun-cancel")?.click();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-organization-department-dialog")).toBeNull());

    expect(title).toBe(Resources.organizationNewDepartment);
  });

  it("shows a teammate who reports to you as their own card, with no unit row", async () => {
    await create(tree => tree.reports.find(t => t.id === "offline"));

    expect([one(":scope > nol-teamrun-organization-card.self").getAttribute("aria-label"), root().querySelectorAll(":scope > .department").length])
      .toEqual(["Offline", 0]);
  });
});
