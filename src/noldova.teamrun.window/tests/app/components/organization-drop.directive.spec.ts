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
import type { JsonValue } from "@noldova/context.json";
import { WindowPartTokens } from "@noldova/desktop.window";
import { Department, MethodName, OrganizationParent } from "@noldova/teamrun.protocol";

import { OrganizationDropDirective } from "../../../src/app/components/organization-drop.directive";
import { OrganizationCatalog } from "../../../src/app/services/organization-catalog";
import { OrganizationStoreService } from "../../../src/app/services/organization-store.service";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../../fixtures/part-reads.fixture";
import { RecordedRequest } from "../../fixtures/recorded-request.fixture";
import { Required } from "../../fixtures/required.fixture";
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
  const over = "nol-teamrun-organization-drop-over";
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<DropHostComponent>;
  let asked: RecordedRequest[];

  const partOf = (selector: string): HTMLElement => Required.of(PartReads.elementOf(fixture.nativeElement).querySelector<HTMLElement>(selector));
  const fire = (selector: string, type: string, data: DataTransfer): DragEvent => {
    const event = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data });
    partOf(selector).dispatchEvent(event);
    return event;
  };
  const dragAsync = async (from: string, to: string): Promise<boolean> => {
    const data = new DataTransfer();
    fire(from, "dragstart", data);
    const taken = fire(to, "dragover", data).defaultPrevented;
    await fixture.whenStable();
    const highlighted = partOf(to).classList.contains(over);
    fire(to, "drop", data);
    fire(from, "dragend", data);
    await fixture.whenStable();
    return taken && highlighted && !partOf(to).classList.contains(over);
  };
  const record = (method: MethodName) => (parameters: JsonValue): null => {
    asked.push(new RecordedRequest(method, parameters));
    return null;
  };

  beforeEach(async () => {
    asked = [];
    context = SampleData.createContext()
      .answer(MethodName.OrganizationList, () => [SampleData.organizationOf([
        new Department("design", "Design", "department", OrganizationParent.person, null, 0, "c", "u"),
        new Department("ops", "Ops", "department", OrganizationParent.person, null, 1, "c", "u")
      ], []).toJson()])
      .answer(MethodName.DepartmentMove, record(MethodName.DepartmentMove))
      .answer(MethodName.TeammatePlace, record(MethodName.TeammatePlace));
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    fixture = TestBed.createComponent(DropHostComponent);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(OrganizationCatalog.of(context).organizations()[0]?.departments.length).toBe(2));
  });

  afterEach(() => {
    OrganizationStoreService.release(context);
  });

  it("lets a department or teammate be dragged only while editing, and never the person", async () => {
    const draggable = (): (string | null)[] => [partOf(".source").getAttribute("draggable"), partOf(".target").getAttribute("draggable")];
    const states = [draggable()];
    fixture.componentInstance.source.set(OrganizationParent.teammate("bob"));
    fixture.componentInstance.target.set(OrganizationParent.person);
    await fixture.whenStable();
    states.push(draggable());
    fixture.componentInstance.editing.set(false);
    await fixture.whenStable();
    states.push(draggable());

    expect(states).toEqual([["true", "true"], ["true", null], [null, null]]);
  });

  it("moves a dragged department or places a dragged teammate under the node it is dropped on, highlighting that node while it is over it", async () => {
    const moved = await dragAsync(".source", ".target");
    fixture.componentInstance.source.set(OrganizationParent.teammate("bob"));
    await fixture.whenStable();
    const placed = await dragAsync(".source", ".target");
    await Wait.until(() => expect(asked.length).toBe(2));

    const parent = { kind: "Department", id: "design" };
    expect([moved, placed, asked]).toEqual([true, true, [
      new RecordedRequest(MethodName.DepartmentMove, { organizationId: "my-organization", departmentId: "ops", parent, order: Number.MAX_SAFE_INTEGER }),
      new RecordedRequest(MethodName.TeammatePlace, { organizationId: "my-organization", teammateId: "bob", parent, order: Number.MAX_SAFE_INTEGER })
    ]]);
  });

  it("takes no drag while not editing, nor a node dropped on itself, nor a drag that carries no node", async () => {
    const own = new DataTransfer();
    fire(".source", "dragstart", own);
    const onItself = fire(".source", "dragover", own).defaultPrevented;
    fire(".source", "drop", own);
    fire(".source", "dragend", own);
    const foreign = new DataTransfer();
    foreign.setData("text/plain", "Department:ops");
    const unknown = fire(".target", "dragover", foreign).defaultPrevented;
    fixture.componentInstance.editing.set(false);
    await fixture.whenStable();
    const unedited = new DataTransfer();
    fire(".source", "dragstart", unedited);
    unedited.setData("application/x-noldova-organization-node", "Department:ops");
    const notEditing = fire(".target", "dragover", unedited).defaultPrevented;
    fire(".target", "drop", unedited);
    await fixture.whenStable();

    expect([onItself, unknown, notEditing, partOf(".target").classList.contains(over), asked]).toEqual([false, false, false, false, []]);
  });

  it("stops highlighting a node the drag leaves", async () => {
    const data = new DataTransfer();
    fire(".source", "dragstart", data);
    fire(".target", "dragover", data);
    await fixture.whenStable();
    const entered = partOf(".target").classList.contains(over);
    fire(".target", "dragleave", data);
    await fixture.whenStable();

    expect([entered, partOf(".target").classList.contains(over)]).toEqual([true, false]);
  });
});
