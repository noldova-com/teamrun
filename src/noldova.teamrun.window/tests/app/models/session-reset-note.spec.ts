/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, MessageAuthor } from "@noldova/teamrun.protocol";

import { SessionResetNote } from "../../../src/app/models/session-reset-note";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SessionResets } from "../../fixtures/session-resets.fixture";

describe("SessionResetNote", () => {

  it("reads whose session a TeamRun divider reset, who reset it and when, and a missing or unreadable name as none", () => {
    expect([
      SessionResetNote.of(SessionResets.message(MessageAuthor.TeamRun, SessionResets.note(SessionResets.payload({ teammateName: "Alice", byName: "Bob" })))),
      SessionResetNote.of(SessionResets.message(MessageAuthor.TeamRun, SessionResets.note(SessionResets.payload({ teammateName: null })))),
      SessionResetNote.of(SessionResets.message(MessageAuthor.TeamRun, SessionResets.note(SessionResets.payload({ teammateName: 4, byName: false }))))
    ]).toEqual([
      new SessionResetNote("Alice", "Bob", SampleData.timestamp),
      new SessionResetNote(null, null, SampleData.timestamp),
      new SessionResetNote(null, null, SampleData.timestamp)
    ]);
  });

  it("reads no divider from a message of another author, or from a detail that isn't a reset note", () => {
    expect([
      SessionResetNote.of(SessionResets.message(MessageAuthor.User, SessionResets.note(SessionResets.payload({ teammateName: "Alice" })))),
      SessionResetNote.of(SessionResets.message(MessageAuthor.TeamRun)),
      SessionResetNote.of(SessionResets.message(MessageAuthor.TeamRun, SessionResets.note(SessionResets.payload({ teammateName: "Alice" }), DetailKind.Text))),
      SessionResetNote.of(SessionResets.message(MessageAuthor.TeamRun, SessionResets.note(null), SessionResets.note(["sessionReset"]), SessionResets.note({ source: "wake" })))
    ]).toEqual([null, null, null, null]);
  });
});
