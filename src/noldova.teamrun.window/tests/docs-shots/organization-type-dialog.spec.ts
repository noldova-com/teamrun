/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { userEvent } from "vitest/browser";

import "@noldova/context.core";
import { MethodName, NodeType, Organization, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { DefaultTheme, DialogService, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../fixtures/part-reads.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { OrganizationTypeDialogComponent } from "../../src/app/components/organization-type-dialog/organization-type-dialog.component";
import { OrganizationScope } from "../../src/app/services/organization-scope";
import { OrganizationStoreService } from "../../src/app/services/organization-store.service";

describe("the organization page's New type dialog docs shot", () => {
  const types = [new NodeType("department", "Department", "domain", "blue", SampleData.timestamp, SampleData.timestamp),
    new NodeType("team", "Team", "groups", "teal", SampleData.timestamp, SampleData.timestamp),
    new NodeType("squad", "Squad", "apartment", "green", SampleData.timestamp, SampleData.timestamp)];
  const organization = new Organization(ProtocolResources.defaultOrganizationId, "My organization", null, 0, SampleData.timestamp, SampleData.timestamp,
    types, [], []);
  let context: FakeWindowPartContext;

  const dialog = (): HTMLElement => Required.of([...document.querySelectorAll<HTMLElement>("nol-teamrun-organization-type-dialog")].at(-1));
  const one = (selector: string): HTMLElement => Required.of(dialog().querySelector<HTMLElement>(selector));

  beforeEach(() => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    context = new FakeWindowPartContext().answer(MethodName.OrganizationList, () => [organization.toJson()]);
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    OrganizationStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows a new type's name, the icon chooser and the colour TeamRun picked beside the types there are, in light and dark", async () => {
    const store = new OrganizationStoreService(context, new OrganizationScope());
    await Wait.until(() => expect(store.organization().nodeTypes.map(t => t.id)).toEqual(["department", "team", "squad"]));
    OrganizationTypeDialogComponent.open(TestBed.inject(DialogService), store, null);
    await Wait.until(() => expect(one(".nol-dialog-title").textContent.trim()).toBe("New type"));
    await userEvent.type(one("input.nol-teamrun-type-name"), "Guild");

    await Wait.until(() => expect(one(".nol-teamrun-type-color [role=radio][aria-checked=true]").getAttribute("aria-label")).toBe("Amber"));
    await Wait.until(() => expect(dialog().querySelectorAll(".nol-icon-chooser-cell").length).toBeGreaterThan(40));
    await Wait.until(() => expect(PartReads.inputOf(one("input.nol-teamrun-type-name")).value).toBe("Guild"));
    await DocsShot.takeAsync("organization-type-dialog", one("nol-dialog"));
  });
});
