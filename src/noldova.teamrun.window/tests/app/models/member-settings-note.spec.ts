/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { DetailKind, MessageAuthor } from "@noldova/teamrun.protocol";

import { MemberSettingsNote } from "../../../src/app/models/member-settings-note";
import { MemberSettingsNotes } from "../../fixtures/member-settings-notes.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SessionResets } from "../../fixtures/session-resets.fixture";

describe("MemberSettingsNote", () => {

  it("reads the model, effort and speed a TeamRun note set for a teammate in this chat, who set them and when", () => {
    expect([
      MemberSettingsNote.of(SessionResets.message(MessageAuthor.TeamRun, MemberSettingsNotes.note(MemberSettingsNotes.payload({ teammateName: "Bob", byName: null, settings: { model: "opus", effort: "high", speed: null } })))),
      MemberSettingsNote.of(SessionResets.message(MessageAuthor.TeamRun, MemberSettingsNotes.note(MemberSettingsNotes.payload({ teammateName: "Bob", byName: "Alice", settings: { model: null, effort: null, speed: "fast" } }))))
    ]).toEqual([
      new MemberSettingsNote("Bob", null, "opus", "high", null, SampleData.timestamp),
      new MemberSettingsNote("Bob", "Alice", null, null, "fast", SampleData.timestamp)
    ]);
  });

  it("reads a note whose settings are null, or missing, as the teammate's own settings again", () => {
    const cleared = MemberSettingsNote.of(SessionResets.message(MessageAuthor.TeamRun, MemberSettingsNotes.note(MemberSettingsNotes.payload({ teammateName: "Bob", byName: "Alice", settings: null }))));
    const missing = MemberSettingsNote.of(SessionResets.message(MessageAuthor.TeamRun, MemberSettingsNotes.note(MemberSettingsNotes.payload({ teammateName: "Bob" }))));

    expect([cleared, missing]).toEqual([
      new MemberSettingsNote("Bob", "Alice", null, null, null, SampleData.timestamp),
      new MemberSettingsNote("Bob", null, null, null, null, SampleData.timestamp)
    ]);
    expect([cleared?.cleared, missing?.cleared]).toEqual([true, true]);
  });

  it("reads settings that aren't an object, and values that aren't text, as none, and a missing or unreadable teammate name as empty", () => {
    expect([
      MemberSettingsNote.of(SessionResets.message(MessageAuthor.TeamRun, MemberSettingsNotes.note(MemberSettingsNotes.payload({ teammateName: "Bob", settings: ["opus"] })))),
      MemberSettingsNote.of(SessionResets.message(MessageAuthor.TeamRun, MemberSettingsNotes.note(MemberSettingsNotes.payload({ teammateName: "Bob", settings: "opus" })))),
      MemberSettingsNote.of(SessionResets.message(MessageAuthor.TeamRun, MemberSettingsNotes.note(MemberSettingsNotes.payload({ teammateName: 4, byName: false, settings: { model: 1, effort: true, speed: [] } })))),
      MemberSettingsNote.of(SessionResets.message(MessageAuthor.TeamRun, MemberSettingsNotes.note(MemberSettingsNotes.payload({ settings: { model: "opus" } }))))
    ]).toEqual([
      new MemberSettingsNote("Bob", null, null, null, null, SampleData.timestamp),
      new MemberSettingsNote("Bob", null, null, null, null, SampleData.timestamp),
      new MemberSettingsNote("", null, null, null, null, SampleData.timestamp),
      new MemberSettingsNote("", null, "opus", null, null, SampleData.timestamp)
    ]);
  });

  it("reads the provider a note moved a teammate to in this chat, and that it's back on its own", () => {
    const read = (payload: JsonObject): MemberSettingsNote | null =>
      MemberSettingsNote.of(SessionResets.message(MessageAuthor.TeamRun, MemberSettingsNotes.note(MemberSettingsNotes.payload(payload))));
    const moved = read({ teammateName: "Bob", settings: { model: null, effort: null, speed: null }, provider: "Home · Claude Code" });
    const back = read({ teammateName: "Bob", settings: null, provider: null });

    expect([moved, back]).toEqual([
      new MemberSettingsNote("Bob", null, null, null, null, SampleData.timestamp, "Home · Claude Code"),
      new MemberSettingsNote("Bob", null, null, null, null, SampleData.timestamp)
    ]);
    expect([moved?.cleared, back?.cleared]).toEqual([false, true]);
  });

  it("reads the provider whose default model a teammate went back to in this chat, which isn't its own settings", () => {
    const note = MemberSettingsNote.of(SessionResets.message(MessageAuthor.TeamRun, MemberSettingsNotes.note(MemberSettingsNotes.payload({ teammateName: "Bob",
      settings: { model: null, effort: null, speed: null, providerId: "a3" }, names: { model: null, effort: null, speed: null }, defaultOf: "Home · Claude Code" }))));

    expect(note).toEqual(new MemberSettingsNote("Bob", null, null, null, null, SampleData.timestamp, null, "Home · Claude Code"));
    expect(note?.cleared).toBe(false);
  });

  it("reads the names the person sees for the model, effort and speed, and the saved ids where a note has no name", () => {
    const settings = { model: "opus", effort: "xhigh", speed: "fast" };
    const read = (payload: JsonObject): MemberSettingsNote | null =>
      MemberSettingsNote.of(SessionResets.message(MessageAuthor.TeamRun, MemberSettingsNotes.note(MemberSettingsNotes.payload({ teammateName: "Bob", settings, ...payload }))));

    expect([read({ names: { model: "Opus 5.6", effort: "Extra high", speed: "Fast mode" } }), read({ names: { model: "Opus 5.6", effort: null } }), read({})]).toEqual([
      new MemberSettingsNote("Bob", null, "Opus 5.6", "Extra high", "Fast mode", SampleData.timestamp),
      new MemberSettingsNote("Bob", null, "Opus 5.6", "xhigh", "fast", SampleData.timestamp),
      new MemberSettingsNote("Bob", null, "opus", "xhigh", "fast", SampleData.timestamp)
    ]);
  });

  it("calls the settings cleared only while the model, effort and speed are all none", () => {
    expect([
      new MemberSettingsNote("Bob", null, null, null, null, SampleData.timestamp),
      new MemberSettingsNote("Bob", null, "opus", null, null, SampleData.timestamp),
      new MemberSettingsNote("Bob", null, null, "high", null, SampleData.timestamp),
      new MemberSettingsNote("Bob", null, null, null, "fast", SampleData.timestamp)
    ].map(t => t.cleared)).toEqual([true, false, false, false]);
  });

  it("reads no note from a message of another author, or from a detail that isn't a member settings note", () => {
    expect([
      MemberSettingsNote.of(SessionResets.message(MessageAuthor.User, MemberSettingsNotes.note(MemberSettingsNotes.payload({ teammateName: "Bob", settings: null })))),
      MemberSettingsNote.of(SessionResets.message(MessageAuthor.TeamRun)),
      MemberSettingsNote.of(SessionResets.message(MessageAuthor.TeamRun, MemberSettingsNotes.note(MemberSettingsNotes.payload({ teammateName: "Bob", settings: null }), DetailKind.Text))),
      MemberSettingsNote.of(SessionResets.message(MessageAuthor.TeamRun, MemberSettingsNotes.note(null), MemberSettingsNotes.note("memberSettings"),
        MemberSettingsNotes.note(["memberSettings"]), MemberSettingsNotes.note({ source: "sessionReset", teammateName: "Bob" })))
    ]).toEqual([null, null, null, null]);
  });

  it("reads the first member settings note among a message's details", () => {
    expect(MemberSettingsNote.of(SessionResets.message(MessageAuthor.TeamRun, MemberSettingsNotes.note({ source: "wake" }),
      MemberSettingsNotes.note(MemberSettingsNotes.payload({ teammateName: "Bob", settings: null })),
      MemberSettingsNotes.note(MemberSettingsNotes.payload({ teammateName: "Carol", settings: null })))))
      .toEqual(new MemberSettingsNote("Bob", null, null, null, null, SampleData.timestamp));
  });
});
