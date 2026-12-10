/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import { SessionCompactedLineComponent } from "../../../../src/app/components/session-compacted-line/session-compacted-line.component";
import { SessionCompactedNote } from "../../../../src/app/models/session-compacted-note";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SessionResets } from "../../../fixtures/session-resets.fixture";

describe("SessionCompactedLineComponent", () => {
  let fixture: ComponentFixture<SessionCompactedLineComponent>;
  let root: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({});
    fixture = TestBed.createComponent(SessionCompactedLineComponent);
    fixture.componentRef.setInput("note", new SessionCompactedNote("Alice", "The notes are written.\nThe plan is next.", SampleData.timestamp));
    fixture.componentRef.setInput("labelId", "line-1");
    fixture.autoDetectChanges();
    await fixture.whenStable();
    root = PartReads.elementOf(fixture.nativeElement);
  });

  it("shows whose session TeamRun compacted and when, as a separator, with the summary closed under it until opened", async () => {
    const line = PartReads.one(root, ".nol-teamrun-session-compacted-line");
    const text = PartReads.one(root, ".nol-teamrun-session-compacted-text");
    const summary = PartReads.one(root, ".nol-teamrun-session-compacted-summary");
    const closed = summary.hasAttribute("open");
    PartReads.one(root, ".nol-teamrun-session-compacted-toggle").click();
    await fixture.whenStable();

    const shown = `Alice's session compacted by TeamRun · ${SessionResets.time()}`;
    const toggle = PartReads.text(root, ".nol-teamrun-session-compacted-toggle");
    expect([line.getAttribute("role"), line.getAttribute("aria-label"), text.textContent?.trim(), text.id, toggle,
      String(closed), String(summary.hasAttribute("open")), PartReads.text(root, ".nol-teamrun-session-compacted-summary-text")])
      .toEqual(["separator", shown, shown, "line-1", "TeamRun's summary", "false", "true", "The notes are written.\nThe plan is next."]);
  });

  it("names the default teammate when the divider names no teammate", async () => {
    fixture.componentRef.setInput("note", new SessionCompactedNote(null, "Done.", SampleData.timestamp));
    await fixture.whenStable();

    expect(PartReads.text(root, ".nol-teamrun-session-compacted-text")).toBe(`The default teammate's session compacted by TeamRun · ${SessionResets.time()}`);
  });
});
