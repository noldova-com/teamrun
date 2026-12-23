/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import { MemberSettingsLineComponent } from "../../../../src/app/components/member-settings-line/member-settings-line.component";
import { MemberSettingsNote } from "../../../../src/app/models/member-settings-note";
import { TimeFormatService } from "../../../../src/app/services/time-format.service";
import { MemberSettingsNotes } from "../../../fixtures/member-settings-notes.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SessionResets } from "../../../fixtures/session-resets.fixture";

describe("MemberSettingsLineComponent", () => {
  let fixture: ComponentFixture<MemberSettingsLineComponent>;
  let root: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({});
    fixture = TestBed.createComponent(MemberSettingsLineComponent);
    fixture.componentRef.setInput("note", new MemberSettingsNote("Bob", null, "opus", "high", null, SampleData.timestamp));
    fixture.componentRef.setInput("labelId", "line-1");
    fixture.autoDetectChanges();
    await fixture.whenStable();
    root = PartReads.elementOf(fixture.nativeElement);
  });

  it("says as a note that you set a teammate's model and effort for this chat, and when, labelling its row by its text", () => {
    const line = PartReads.one(root, ".nol-teamrun-member-settings-line");
    const text = PartReads.one(root, ".nol-teamrun-member-settings-text");

    expect([line.tagName, line.getAttribute("role"), line.getAttribute("aria-label"), text.textContent?.trim(), text.id])
      .toEqual(["P", "note", `You set Bob's model opus, effort high for this chat · ${SessionResets.time()}`, `You set Bob's model opus, effort high for this chat · ${SessionResets.time()}`, "line-1"]);
  });

  it("names only the values the note set, with the model, effort and speed in that order, and the teammate who set them", async () => {
    expect([
      await MemberSettingsNotes.shownAsync(fixture, new MemberSettingsNote("Bob", "Alice", null, null, "fast", SampleData.timestamp)),
      await MemberSettingsNotes.shownAsync(fixture, new MemberSettingsNote("Bob", null, "opus", "high", "fast", SampleData.timestamp)),
      await MemberSettingsNotes.shownAsync(fixture, new MemberSettingsNote("Bob", "Alice", null, "low", null, SampleData.timestamp))
    ]).toEqual([
      `Alice set Bob's speed fast for this chat · ${SessionResets.time()}`,
      `You set Bob's model opus, effort high, speed fast for this chat · ${SessionResets.time()}`,
      `Alice set Bob's effort low for this chat · ${SessionResets.time()}`
    ]);
  });

  it("names a model whose id is a file path by its file name in the note", async () => {
    expect(await MemberSettingsNotes.shownAsync(fixture, new MemberSettingsNote("Bob", null, "/models/Qwen2.5-7B-Instruct/", null, null, SampleData.timestamp)))
      .toBe(`You set Bob's model Qwen2.5-7B-Instruct for this chat · ${SessionResets.time()}`);
  });

  it("says the teammate's model and effort were cleared for this chat when the note set none, by you or by a teammate", async () => {
    expect([
      await MemberSettingsNotes.shownAsync(fixture, new MemberSettingsNote("Bob", null, null, null, null, SampleData.timestamp)),
      await MemberSettingsNotes.shownAsync(fixture, new MemberSettingsNote("Bob", "Alice", null, null, null, SampleData.timestamp))
    ]).toEqual([
      `You cleared Bob's model and effort for this chat · ${SessionResets.time()}`,
      `Alice cleared Bob's model and effort for this chat · ${SessionResets.time()}`
    ]);
  });

  for (const [clock, format, shown] of [["24 hours", "HH:mm", "14:05"], ["AM and PM", "h:mm a", "2:05 PM"]] as const)
    it(`writes when in the person's format, with ${clock}`, async () => {
      const context = SampleData.createContext();
      TimeFormatService.register(context);
      try {
        fixture.componentRef.setInput("note", new MemberSettingsNote("Bob", null, "opus", null, null, new Date(2026, 9, 12, 14, 5).toISOString()));
        context.changeSetting("desktop.timeFormat", format);
        await fixture.whenStable();

        expect(PartReads.text(root, ".nol-teamrun-member-settings-text")).toBe(`You set Bob's model opus for this chat · ${shown}`);
      }
      finally {
        TimeFormatService.release(context);
      }
    });
});
