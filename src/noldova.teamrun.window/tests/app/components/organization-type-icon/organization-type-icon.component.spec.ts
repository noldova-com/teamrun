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
  const icon = ".material-symbols-rounded";
  let fixture: ComponentFixture<OrganizationTypeIconComponent>;

  beforeEach(() => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    TestBed.configureTestingModule({});
    fixture = TestBed.createComponent(OrganizationTypeIconComponent);
  });

  afterEach(() => AppearanceFixture.reset());

  it("shows a type's icon in its color, hidden from screen readers, with room to be seen", async () => {
    fixture.componentRef.setInput("type", new NodeType("squad", "Squad", "apartment", "#1a2b3c", SampleData.timestamp, SampleData.timestamp));
    await fixture.whenStable();
    const shown = PartReads.one(PartReads.elementOf(fixture.nativeElement), icon);
    const box = shown.getBoundingClientRect();

    expect([shown.textContent?.trim(), shown.getAttribute("aria-hidden"), getComputedStyle(shown).color]).toEqual(["apartment", "true", "rgb(26, 43, 60)"]);
    expect([box.width > 0, box.height > 0]).toEqual([true, true]);
  });

  it("shows a unit's own color over its type's, and a colored type without an icon as the default icon", async () => {
    fixture.componentRef.setInput("type", new NodeType("squad", "Squad", "apartment", "#1a2b3c", SampleData.timestamp, SampleData.timestamp));
    fixture.componentRef.setInput("color", "#0a0b0c");
    await fixture.whenStable();
    const own = getComputedStyle(PartReads.one(PartReads.elementOf(fixture.nativeElement), icon)).color;
    fixture.componentRef.setInput("type", new NodeType("plain", "Plain", null, "#1a2b3c", SampleData.timestamp, SampleData.timestamp));
    fixture.componentRef.setInput("color", undefined);
    await fixture.whenStable();
    const shown = PartReads.one(PartReads.elementOf(fixture.nativeElement), icon);

    expect([own, shown.textContent?.trim(), getComputedStyle(shown).color]).toEqual(["rgb(10, 11, 12)", "category", "rgb(26, 43, 60)"]);
  });

  it("shows nothing for no type, a type without an icon or color, or one whose unit clears the color", async () => {
    fixture.componentRef.setInput("type", new NodeType("plain", "Plain", null, "#1a2b3c", SampleData.timestamp, SampleData.timestamp));
    fixture.componentRef.setInput("color", null);
    await fixture.whenStable();
    const cleared = PartReads.elementOf(fixture.nativeElement).querySelector(icon);
    fixture.componentRef.setInput("color", undefined);

    fixture.componentRef.setInput("type", null);
    await fixture.whenStable();
    const none = PartReads.elementOf(fixture.nativeElement).querySelector(icon);
    fixture.componentRef.setInput("type", new NodeType("plain", "Plain", null, null, SampleData.timestamp, SampleData.timestamp));
    await fixture.whenStable();

    expect([cleared, none, PartReads.elementOf(fixture.nativeElement).querySelector(icon)]).toEqual([null, null, null]);
  });
});
