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
import { Clock } from "../../../fixtures/clock.fixture";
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
      .toEqual(["P", "note", `You set Bob's model opus, effort High for this chat · ${SessionResets.time()}`, `You set Bob's model opus, effort High for this chat · ${SessionResets.time()}`, "line-1"]);
  });

  it("names only the values the note set, with the model, effort and speed in that order, and the teammate who set them", async () => {
    expect([
      await MemberSettingsNotes.shownAsync(fixture, new MemberSettingsNote("Bob", "Alice", null, null, "fast", SampleData.timestamp)),
      await MemberSettingsNotes.shownAsync(fixture, new MemberSettingsNote("Bob", null, "opus", "high", "fast", SampleData.timestamp)),
      await MemberSettingsNotes.shownAsync(fixture, new MemberSettingsNote("Bob", "Alice", null, "low", null, SampleData.timestamp))
    ]).toEqual([
      `Alice set Bob's speed Fast for this chat · ${SessionResets.time()}`,
      `You set Bob's model opus, effort High, speed Fast for this chat · ${SessionResets.time()}`,
      `Alice set Bob's effort Low for this chat · ${SessionResets.time()}`
    ]);
  });

  it("names a model whose id is a file path by its file name in the note", async () => {
    expect(await MemberSettingsNotes.shownAsync(fixture, new MemberSettingsNote("Bob", null, "/models/Qwen2.5-7B-Instruct/", null, null, SampleData.timestamp)))
      .toBe(`You set Bob's model Qwen2.5-7B-Instruct for this chat · ${SessionResets.time()}`);
  });

  it("says the teammate is back on their own settings when the note set none, by you or by a teammate", async () => {
    expect([
      await MemberSettingsNotes.shownAsync(fixture, new MemberSettingsNote("Bob", null, null, null, null, SampleData.timestamp)),
      await MemberSettingsNotes.shownAsync(fixture, new MemberSettingsNote("Bob", "Alice", null, null, null, SampleData.timestamp))
    ]).toEqual([
      `You changed Bob back to their own settings in this chat · ${SessionResets.time()}`,
      `Alice changed Bob back to their own settings in this chat · ${SessionResets.time()}`
    ]);
  });

  it("names the provider a teammate was moved to for this chat before its model", async () => {
    expect([
      await MemberSettingsNotes.shownAsync(fixture, new MemberSettingsNote("Bob", null, "opus", "high", null, SampleData.timestamp, "Home · Claude Code")),
      await MemberSettingsNotes.shownAsync(fixture, new MemberSettingsNote("Bob", "Alice", null, null, null, SampleData.timestamp, "Home · Claude Code"))
    ]).toEqual([
      `You changed Bob to Home · Claude Code with opus, effort High in this chat · ${SessionResets.time()}`,
      `Alice changed Bob to Home · Claude Code in this chat · ${SessionResets.time()}`
    ]);
  });

  it("says that a teammate went back to the default model of the chat's provider", async () => {
    expect([
      await MemberSettingsNotes.shownAsync(fixture, new MemberSettingsNote("Bob", null, null, null, null, SampleData.timestamp, null, "Home · Claude Code")),
      await MemberSettingsNotes.shownAsync(fixture, new MemberSettingsNote("Bob", "Alice", null, null, null, SampleData.timestamp, null, "Home · Claude Code"))
    ]).toEqual([
      `You changed Bob to the default model of Home · Claude Code in this chat · ${SessionResets.time()}`,
      `Alice changed Bob to the default model of Home · Claude Code in this chat · ${SessionResets.time()}`
    ]);
  });

  for (const clock of Clock.all)
    it(`writes when in the person's format, with ${clock.name}`, async () => {
      const context = SampleData.createContext();
      TimeFormatService.register(context);
      try {
        fixture.componentRef.setInput("note", new MemberSettingsNote("Bob", null, "opus", null, null, new Date(2026, 9, 12, 14, 5).toISOString()));
        clock.choose(context);
        await fixture.whenStable();

        expect(PartReads.text(root, ".nol-teamrun-member-settings-text")).toBe(`You set Bob's model opus for this chat · ${clock.pick("14:05", "2:05 PM")}`);
      }
      finally {
        TimeFormatService.release(context);
      }
    });
});
