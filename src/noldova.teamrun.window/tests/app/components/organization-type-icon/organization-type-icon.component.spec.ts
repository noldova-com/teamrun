/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { NodeType } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { OrganizationTypeIconComponent } from "../../../../src/app/components/organization-type-icon/organization-type-icon.component";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";

describe("OrganizationTypeIconComponent", () => {
  let fixture: ComponentFixture<OrganizationTypeIconComponent>;

  const showAsync = async (type: NodeType | null): Promise<HTMLElement | null> => {
    fixture.componentRef.setInput("type", type);
    await fixture.whenStable();
    return PartReads.elementOf(fixture.nativeElement).querySelector<HTMLElement>(".material-symbols-rounded");
  };

  beforeEach(() => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    TestBed.configureTestingModule({});
    fixture = TestBed.createComponent(OrganizationTypeIconComponent);
  });

  afterEach(() => AppearanceFixture.reset());

  it("shows a type's icon in its color, hidden from screen readers, with room to be seen", async () => {
    const icon = await showAsync(new NodeType("squad", "Squad", "apartment", "#1a2b3c", SampleData.timestamp, SampleData.timestamp));
    const box = icon?.getBoundingClientRect();

    expect([icon?.textContent?.trim(), icon?.getAttribute("aria-hidden"), Object.isNullOrUndefined(icon) ? null : getComputedStyle(icon).color])
      .toEqual(["apartment", "true", "rgb(26, 43, 60)"]);
    expect([(box?.width ?? 0) > 0, (box?.height ?? 0) > 0]).toEqual([true, true]);
  });

  it("shows nothing for no type or a type without an icon", async () => {
    const none = await showAsync(null);
    const plain = await showAsync(new NodeType("plain", "Plain", null, null, SampleData.timestamp, SampleData.timestamp));

    expect([none, plain]).toEqual([null, null]);
  });
});
