/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { Component, signal, type WritableSignal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { Department, MethodName, OrganizationParent } from "@noldova/teamrun.protocol";

import { OrganizationDropDirective } from "../../../src/app/components/organization-drop.directive";
import { OrganizationCatalog } from "../../../src/app/services/organization-catalog";
import { OrganizationStoreService } from "../../../src/app/services/organization-store.service";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { OrganizationDrag } from "../../fixtures/organization-drag.fixture";
import { RecordedRequest } from "../../fixtures/recorded-request.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

@Component({
  imports: [OrganizationDropDirective],
  providers: [OrganizationStoreService.provider],
  template: `<div class="source" [nolTeamrunOrganizationDrop]="source()" [nolTeamrunOrganizationDropEditing]="editing()"></div>
    <div class="target" [nolTeamrunOrganizationDrop]="target()" [nolTeamrunOrganizationDropEditing]="editing()"></div>`
})
class DropHostComponent {
  public readonly source: WritableSignal<OrganizationParent> = signal(OrganizationParent.department("ops"));
  public readonly target: WritableSignal<OrganizationParent> = signal(OrganizationParent.department("design"));
  public readonly editing: WritableSignal<boolean> = signal(true);
}

describe("OrganizationDropDirective", () => {
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<DropHostComponent>;
  let drag: OrganizationDrag<DropHostComponent>;

  beforeEach(async () => {
    context = SampleData.createContext()
      .answer(MethodName.OrganizationList, () => [SampleData.organizationOf([
        new Department("design", "Design", "department", OrganizationParent.person, null, 0, "c", "u"),
        new Department("ops", "Ops", "department", OrganizationParent.person, null, 1, "c", "u")
      ], []).toJson()])
      .answer(MethodName.DepartmentMove, t => drag.record(MethodName.DepartmentMove, t))
      .answer(MethodName.TeammatePlace, t => drag.record(MethodName.TeammatePlace, t));
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    fixture = TestBed.createComponent(DropHostComponent);
    drag = new OrganizationDrag(fixture);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(OrganizationCatalog.of(context).organizations()[0]?.departments.length).toBe(2));
  });

  afterEach(() => {
    OrganizationStoreService.release(context);
  });

  it("lets a department or teammate be dragged only while editing, and never the person", async () => {
    const states = [[drag.partOf(".source").getAttribute("draggable"), drag.partOf(".target").getAttribute("draggable")]];
    fixture.componentInstance.source.set(OrganizationParent.teammate("bob"));
    fixture.componentInstance.target.set(OrganizationParent.person);
    await fixture.whenStable();
    states.push([drag.partOf(".source").getAttribute("draggable"), drag.partOf(".target").getAttribute("draggable")]);
    fixture.componentInstance.editing.set(false);
    await fixture.whenStable();
    states.push([drag.partOf(".source").getAttribute("draggable"), drag.partOf(".target").getAttribute("draggable")]);

    expect(states).toEqual([["true", "true"], ["true", null], [null, null]]);
  });

  it("moves a dragged department or places a dragged teammate under the node it is dropped on, highlighting that node while it is over it", async () => {
    const moved = await drag.dragAsync(".source", ".target");
    fixture.componentInstance.source.set(OrganizationParent.teammate("bob"));
    await fixture.whenStable();
    const placed = await drag.dragAsync(".source", ".target");
    await Wait.until(() => expect(drag.asked.length).toBe(2));

    const parent = { kind: "Department", id: "design" };
    expect([moved, placed, drag.asked]).toEqual([true, true, [
      new RecordedRequest(MethodName.DepartmentMove, { organizationId: "my-organization", departmentId: "ops", parent, order: Number.MAX_SAFE_INTEGER }),
      new RecordedRequest(MethodName.TeammatePlace, { organizationId: "my-organization", teammateId: "bob", parent, order: Number.MAX_SAFE_INTEGER })
    ]]);
  });

  it("takes no drag while not editing, nor a node dropped on itself, nor a drag that carries no node", async () => {
    const own = new DataTransfer();
    drag.fire(".source", "dragstart", own);
    const onItself = drag.fire(".source", "dragover", own).defaultPrevented;
    drag.fire(".source", "drop", own);
    drag.fire(".source", "dragend", own);
    const foreign = new DataTransfer();
    foreign.setData("text/plain", "Department:ops");
    const unknown = drag.fire(".target", "dragover", foreign).defaultPrevented;
    fixture.componentInstance.editing.set(false);
    await fixture.whenStable();
    const unedited = new DataTransfer();
    drag.fire(".source", "dragstart", unedited);
    unedited.setData("application/x-noldova-organization-node", "Department:ops");
    const notEditing = drag.fire(".target", "dragover", unedited).defaultPrevented;
    drag.fire(".target", "drop", unedited);
    await fixture.whenStable();

    expect([onItself, unknown, notEditing, drag.isOver(".target"), drag.asked]).toEqual([false, false, false, false, []]);
  });

  it("stops highlighting a node the drag leaves", async () => {
    const data = new DataTransfer();
    drag.fire(".source", "dragstart", data);
    drag.fire(".target", "dragover", data);
    await fixture.whenStable();
    const entered = drag.isOver(".target");
    drag.fire(".target", "dragleave", data);
    await fixture.whenStable();

    expect([entered, drag.isOver(".target")]).toEqual([true, false]);
  });
});
