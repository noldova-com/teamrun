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
import { MethodName, type Organization, type OrganizationTarget, type Teammate } from "@noldova/teamrun.protocol";

import { OrganizationDepartmentComponent } from "../../src/app/components/organization-department/organization-department.component";
import { OrganizationNode } from "../../src/app/models/organization.node";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { OrganizationLayoutService } from "../../src/app/services/organization-layout.service";
import { OrganizationStoreService } from "../../src/app/services/organization-store.service";
import { TeammateStatusStoreService } from "../../src/app/services/teammate-status-store.service";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";
import { TeammateFixture } from "./teammate.fixture";
import { Wait } from "./wait.fixture";

export class OrganizationDepartmentPart {
  public readonly context: FakeWindowPartContext;
  public readonly fixture: ComponentFixture<OrganizationDepartmentComponent>;
  public readonly chosen: string[] = [];

  private constructor(context: FakeWindowPartContext, fixture: ComponentFixture<OrganizationDepartmentComponent>) {
    this.context = context;
    this.fixture = fixture;
  }

  public get root(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public get toggle(): HTMLElement {
    return this.one(":scope > .department .department-toggle");
  }

  public get collapsing(): unknown[] {
    return [this.toggle.getAttribute("aria-expanded"), this.toggle.getAttribute("aria-label"),
      this.root.querySelectorAll(":scope > nol-teamrun-organization-card.leader, :scope > .kids").length, this.texts(":scope > .hidden")];
  }

  public get memberLines(): unknown[] {
    const reports = [...this.root.querySelectorAll<HTMLElement>(":scope > .reports > .report")];
    const starts = reports.filter(t => t.classList.contains("row-start"));
    const rails = starts.filter(t => t.classList.contains("rail"));
    return [reports.filter(t => getComputedStyle(t, "::before").display !== "none").length, starts.map(t => getComputedStyle(t, "::after").display),
      rails.map((t, u) => Math.abs(OrganizationDepartmentPart.busOf(Required.of(starts[u + 1])) - OrganizationDepartmentPart.railEndOf(t)) < 1),
      rails.map(t => getComputedStyle(t, "::after").borderLeftStyle),
      new Set(starts.map(t => Math.round(t.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(t, "::after").left)))).size];
  }

  public static async unitAsync(organization: Organization, id: string, editing: boolean): Promise<OrganizationDepartmentPart> {
    return OrganizationDepartmentPart.createAsync(organization, tree => tree.departments.find(t => t.id === id), editing, []);
  }

  public static async crowdedAsync(organization: Organization, id: string, crowd: readonly Teammate[]): Promise<OrganizationDepartmentPart> {
    return OrganizationDepartmentPart.createAsync(organization, tree => tree.departments.find(t => t.id === id), false, crowd);
  }

  public static async reportAsync(organization: Organization, id: string): Promise<OrganizationDepartmentPart> {
    return OrganizationDepartmentPart.createAsync(organization, tree => tree.reports.find(t => t.id === id), false, []);
  }

  private static async createAsync(organization: Organization, pick: (tree: OrganizationNode) => OrganizationNode | undefined,
    editing: boolean, crowd: readonly Teammate[]): Promise<OrganizationDepartmentPart> {
    const context = SampleData.createContext().answer(MethodName.OrganizationList, () => [organization.toJson()])
      .answer(MethodName.OrganizationLayoutSave, () => null);
    const data = new TeammateFixture(context);
    data.teammates.push(data.reviewer, ...crowd);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: WindowPartTokens.shown, useValue: signal(true).asReadonly() }, { provide: WindowPartTokens.activeDocument, useValue: signal(true).asReadonly() }] });
    const part = new OrganizationDepartmentPart(context, TestBed.createComponent(OrganizationDepartmentComponent));
    part.fixture.componentRef.setInput("node", Required.of(pick(OrganizationNode.treeOf(organization, data.teammates))));
    part.fixture.componentRef.setInput("editing", editing);
    part.fixture.componentInstance.chosen.subscribe((t: OrganizationTarget) => part.chosen.push(`${t.kind}:${t.id ?? ""}`));
    part.fixture.autoDetectChanges();
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    await Wait.until(() => expect(context.count(MethodName.OrganizationLayoutRead)).toBe(1));
    await part.fixture.whenStable();
    return part;
  }

  private static busOf(start: HTMLElement): number {
    return start.getBoundingClientRect().top + Number.parseFloat(getComputedStyle(start, "::after").top);
  }

  private static railEndOf(start: HTMLElement): number {
    return start.getBoundingClientRect().bottom - Number.parseFloat(getComputedStyle(start, "::after").bottom);
  }

  public one(selector: string): HTMLElement {
    return PartReads.one(this.root, selector);
  }

  public texts(selector: string): string[] {
    return PartReads.texts(this.root, selector);
  }

  public release(): void {
    TeammateStatusStoreService.release(this.context);
    OrganizationLayoutService.release(this.context);
    OrganizationStoreService.release(this.context);
    ChatStoreService.release(this.context);
  }
}
