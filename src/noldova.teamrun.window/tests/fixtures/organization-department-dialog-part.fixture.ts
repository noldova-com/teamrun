/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { MethodName, type Organization, OrganizationParent } from "@noldova/teamrun.protocol";
import { DialogService } from "@noldova/ui.components.angular";

import { OrganizationDepartmentDialogComponent } from "../../src/app/components/organization-department-dialog/organization-department-dialog.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { OrganizationScope } from "../../src/app/services/organization-scope";
import { OrganizationStoreService } from "../../src/app/services/organization-store.service";
import { DialogBackdrop } from "./dialog-backdrop.fixture";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";
import { TeammateFixture } from "./teammate.fixture";
import { Wait } from "./wait.fixture";

export class OrganizationDepartmentDialogPart {
  private static readonly DIALOG: string = "nol-teamrun-organization-department-dialog";
  public readonly context: FakeWindowPartContext;

  private constructor(context: FakeWindowPartContext) {
    this.context = context;
  }

  public get root(): HTMLElement {
    const found = [...document.querySelectorAll<HTMLElement>(OrganizationDepartmentDialogPart.DIALOG)].at(-1);
    if (Object.isUndefined(found))
      throw new Error("No unit dialog is open.");
    return found;
  }

  public get save(): HTMLButtonElement {
    return PartReads.buttonOf(this.one(".nol-teamrun-save"));
  }

  public get nameField(): HTMLElement {
    return this.one("input.nol-teamrun-department-name");
  }

  public get name(): string {
    const field = this.nameField;
    return field instanceof HTMLInputElement ? field.value : "";
  }

  public static async openAsync(organization: Organization, create: () => Promise<null> = () => Promise.resolve(null),
    before: (context: FakeWindowPartContext, organizations: OrganizationStoreService) => Promise<void> = () => Promise.resolve()):
    Promise<OrganizationDepartmentDialogPart> {
    const context = SampleData.createContext().answer(MethodName.OrganizationList, () => [organization.toJson()]).answer(MethodName.DepartmentCreate, () => create());
    new TeammateFixture(context);
    TestBed.configureTestingModule({});
    const store = ChatStoreService.of(context);
    const organizations = new OrganizationStoreService(context, new OrganizationScope());
    await Wait.until(() => expect([store.loaded(), organizations.organization().nodeTypes.length]).toEqual([true, organization.nodeTypes.length]));
    await before(context, organizations);
    OrganizationDepartmentDialogComponent.open(TestBed.inject(DialogService), store, organizations, OrganizationParent.department("design"));
    const part = new OrganizationDepartmentDialogPart(context);
    await Wait.until(() => expect(PartReads.text(document, `${OrganizationDepartmentDialogPart.DIALOG} .nol-dialog-title`)).toBeTruthy());
    return part;
  }

  public one(selector: string): HTMLElement {
    return PartReads.one(this.root, selector);
  }

  public text(selector: string): string | undefined {
    return PartReads.text(this.root, selector);
  }

  public async cancelAsync(): Promise<void> {
    this.one(".nol-teamrun-cancel").click();
    await this.closedAsync();
  }

  public async closedAsync(): Promise<void> {
    await Wait.until(() => expect(document.querySelector(OrganizationDepartmentDialogPart.DIALOG)).toBeNull());
    await DialogBackdrop.goneAsync();
  }

  public release(): void {
    OrganizationStoreService.release(this.context);
    ChatStoreService.release(this.context);
  }
}
