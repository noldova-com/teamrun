/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { formatDate } from "@angular/common";
import { LOCALE_ID } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";

import { SessionResetLineComponent } from "../../../../src/app/components/session-reset-line/session-reset-line.component";
import { SessionResetNote } from "../../../../src/app/models/session-reset-note";
import { Resources } from "../../../../src/resources";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";

describe("SessionResetLineComponent", () => {
  let fixture: ComponentFixture<SessionResetLineComponent>;
  let root: HTMLElement;

  const time = (): string => formatDate(SampleData.timestamp, Resources.sessionResetTimeFormat, TestBed.inject(LOCALE_ID));

  beforeEach(async () => {
    TestBed.configureTestingModule({});
    fixture = TestBed.createComponent(SessionResetLineComponent);
    fixture.componentRef.setInput("note", new SessionResetNote("Alice", "Bob", SampleData.timestamp));
    fixture.componentRef.setInput("labelId", "line-1");
    fixture.autoDetectChanges();
    await fixture.whenStable();
    root = PartReads.elementOf(fixture.nativeElement);
  });

  it("shows whose context was reset, by whom and at what time, as a separator with rules on both sides of its text", () => {
    const line = PartReads.one(root, ".nol-teamrun-session-reset-line");
    const text = PartReads.one(root, ".nol-teamrun-session-reset-text");
    const before = getComputedStyle(line, "::before");
    const after = getComputedStyle(line, "::after");

    expect([line.getAttribute("role"), line.getAttribute("aria-label"), text.textContent?.trim(), text.id, before.content, after.content, before.flexGrow, after.flexGrow])
      .toEqual(["separator", `Alice's context reset by Bob · ${time()}`, `Alice's context reset by Bob · ${time()}`, "line-1", "\"\"", "\"\"", "1", "1"]);
  });

  it("names the default teammate when the divider names no teammate, and the person when no teammate reset it", async () => {
    fixture.componentRef.setInput("note", new SessionResetNote(null, null, SampleData.timestamp));
    await fixture.whenStable();

    expect(PartReads.text(root, ".nol-teamrun-session-reset-text")).toBe(`The default teammate's context reset by you · ${time()}`);
  });
});
