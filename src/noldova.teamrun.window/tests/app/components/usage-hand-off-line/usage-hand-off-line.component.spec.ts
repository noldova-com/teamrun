/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import { DetailKind, MessageDetail } from "@noldova/teamrun.protocol";

import { UsageHandOffLineComponent } from "../../../../src/app/components/usage-hand-off-line/usage-hand-off-line.component";
import { Resources } from "../../../../src/resources";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";

describe("UsageHandOffLineComponent", () => {
  let fixture: ComponentFixture<UsageHandOffLineComponent>;
  let root: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({});
    fixture = TestBed.createComponent(UsageHandOffLineComponent);
    fixture.componentRef.setInput("note", new MessageDetail(0, DetailKind.Note, "Bob handed off to Rita: out of usage", { source: "usageHandOff", handedOff: true },
      SampleData.timestamp));
    fixture.componentRef.setInput("labelId", "line-1");
    fixture.autoDetectChanges();
    await fixture.whenStable();
    root = PartReads.elementOf(fixture.nativeElement);
  });

  it("shows a hand-off as a note with the handed-off glyph hidden from the reader, before its text on one line", () => {
    const glyph = PartReads.one(root, ".nol-teamrun-usage-hand-off-glyph");
    const text = PartReads.one(root, ".nol-teamrun-usage-hand-off-text");

    expect([PartReads.one(root, "p").getAttribute("role"), glyph.textContent?.trim(), glyph.getAttribute("aria-hidden"), text.textContent?.trim(), text.id,
      glyph.getBoundingClientRect().right <= text.getBoundingClientRect().left, glyph.getBoundingClientRect().top < text.getBoundingClientRect().bottom])
      .toEqual(["note", Resources.usageHandedOffGlyph, "true", "Bob handed off to Rita: out of usage", "line-1", true, true]);
  });

  it("shows the stopped glyph when the work stopped with no one to hand off to", async () => {
    fixture.componentRef.setInput("note", new MessageDetail(0, DetailKind.Note, "Bob stopped: out of usage", { source: "usageHandOff", handedOff: false },
      SampleData.timestamp));
    await fixture.whenStable();

    expect(PartReads.text(root, ".nol-teamrun-usage-hand-off-glyph")).toBe(Resources.usageStoppedGlyph);
  });
});
