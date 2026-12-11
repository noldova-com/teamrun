/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, MessageAuthor } from "@noldova/teamrun.protocol";

import { SessionCompactedNote } from "../../../src/app/models/session-compacted-note";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SessionResets } from "../../fixtures/session-resets.fixture";

describe("SessionCompactedNote", () => {

  it("reads whose session TeamRun compacted, its summary, when and up to when, and a missing or unreadable name or time as none", () => {
    const named = SessionResets.note({ source: "sessionCompacted", teammateName: "Alice", summary: "Notes done.", throughAt: SampleData.timestamp });
    const unnamed = SessionResets.note({ source: "sessionCompacted", teammateName: 4, summary: "Plan made.", throughAt: 4 });

    expect([SessionCompactedNote.of(SessionResets.message(MessageAuthor.TeamRun, named)),
      SessionCompactedNote.of(SessionResets.message(MessageAuthor.TeamRun, unnamed))]).toEqual([
      new SessionCompactedNote("c1", "m1", "Alice", "Notes done.", "Context reset.", SampleData.timestamp, SampleData.timestamp),
      new SessionCompactedNote("c1", "m1", null, "Plan made.", "Context reset.", SampleData.timestamp, null)
    ]);
  });

  it("reads whether the next turn starts a new session from the summary", () => {
    const replaced = SessionResets.note({ source: "sessionCompacted", teammateName: "Alice", summary: "Notes done.", newSession: true });
    const kept = SessionResets.note({ source: "sessionCompacted", teammateName: "Alice", summary: "Notes done.", newSession: "yes" });

    expect([SessionCompactedNote.of(SessionResets.message(MessageAuthor.TeamRun, replaced)),
      SessionCompactedNote.of(SessionResets.message(MessageAuthor.TeamRun, kept))].map(t => Object.isNull(t) ? null : t.newSession)).toEqual([true, false]);
  });

  it("reads a reply that answered /compact, and a compaction that failed with its note and no summary", () => {
    const answered = SessionResets.note({ source: "sessionCompacted", teammateName: "Alice", summary: "Notes done." });
    const failed = SessionResets.note({ source: "sessionCompacted", teammateName: "Alice", summary: null });

    const reply = SampleData.reply.withDetail(answered);

    expect([SessionCompactedNote.of(reply), SessionCompactedNote.of(SessionResets.message(MessageAuthor.TeamRun, failed))]).toEqual([
      new SessionCompactedNote(reply.chatId, reply.id, "Alice", "Notes done.", "Context reset.", reply.createdAt, null),
      new SessionCompactedNote("c1", "m1", "Alice", null, "Context reset.", SampleData.timestamp, null)
    ]);
  });

  it("reads no line from a person's message or a detail that isn't a compaction note", () => {
    const compacted = SessionResets.note({ source: "sessionCompacted", summary: "Notes done." });
    const text = SessionResets.note({ source: "sessionCompacted", summary: "Notes done." }, DetailKind.Text);
    const others = [SessionResets.note(null), SessionResets.note({ source: "sessionReset", summary: "x" })];

    expect([
      SessionCompactedNote.of(SessionResets.message(MessageAuthor.User, compacted)),
      SessionCompactedNote.of(SessionResets.message(MessageAuthor.TeamRun, text)),
      SessionCompactedNote.of(SessionResets.message(MessageAuthor.TeamRun, ...others))
    ]).toEqual([null, null, null]);
  });
});
