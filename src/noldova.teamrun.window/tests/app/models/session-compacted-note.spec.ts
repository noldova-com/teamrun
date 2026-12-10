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

  it("reads whose session TeamRun compacted, its summary and when, and a missing or unreadable name as none", () => {
    const named = SessionResets.note({ source: "sessionCompacted", teammateName: "Alice", summary: "Notes done." });
    const unnamed = SessionResets.note({ source: "sessionCompacted", teammateName: 4, summary: "Plan made." });

    expect([SessionCompactedNote.of(SessionResets.message(MessageAuthor.TeamRun, named)),
      SessionCompactedNote.of(SessionResets.message(MessageAuthor.TeamRun, unnamed))]).toEqual([
      new SessionCompactedNote("Alice", "Notes done.", SampleData.timestamp),
      new SessionCompactedNote(null, "Plan made.", SampleData.timestamp)
    ]);
  });

  it("reads no line from a failed compaction, a message of another author, or a detail that isn't a compaction note", () => {
    const failed = SessionResets.note({ source: "sessionCompacted", teammateName: "Alice", summary: null });
    const compacted = SessionResets.note({ source: "sessionCompacted", summary: "Notes done." });
    const text = SessionResets.note({ source: "sessionCompacted", summary: "Notes done." }, DetailKind.Text);
    const others = [SessionResets.note(null), SessionResets.note({ source: "sessionReset", summary: "x" })];

    expect([
      SessionCompactedNote.of(SessionResets.message(MessageAuthor.TeamRun, failed)),
      SessionCompactedNote.of(SessionResets.message(MessageAuthor.User, compacted)),
      SessionCompactedNote.of(SessionResets.message(MessageAuthor.TeamRun, text)),
      SessionCompactedNote.of(SessionResets.message(MessageAuthor.TeamRun, ...others))
    ]).toEqual([null, null, null, null]);
  });
});
