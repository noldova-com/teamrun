/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, MessageAuthor } from "@noldova/teamrun.protocol";

import { WaitingNote } from "../../../src/app/models/waiting-note";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SessionResets } from "../../fixtures/session-resets.fixture";

describe("WaitingNote", () => {
  const payload = { source: "wentAhead", chatId: "c2", messageId: "r1", teammateName: "Bob" };

  it("reads which reply of which chat waits, its teammate and since when, and a note from before those were named by its chat alone", () => {
    expect([
      WaitingNote.of(SessionResets.message(MessageAuthor.TeamRun, SessionResets.note(payload))),
      WaitingNote.of(SessionResets.message(MessageAuthor.TeamRun, SessionResets.note({ source: "wentAhead", chatId: "c2" })))
    ]).toEqual([new WaitingNote("c2", "r1", "Bob", SampleData.timestamp), new WaitingNote("c2", null, null, SampleData.timestamp)]);
  });

  it("reads none from another author's message, another detail or source, or a note that names no chat", () => {
    expect([
      WaitingNote.of(SessionResets.message(MessageAuthor.User, SessionResets.note(payload))),
      WaitingNote.of(SessionResets.message(MessageAuthor.TeamRun)),
      WaitingNote.of(SessionResets.message(MessageAuthor.TeamRun, SessionResets.note(payload, DetailKind.Text))),
      WaitingNote.of(SessionResets.message(MessageAuthor.TeamRun, SessionResets.note(null), SessionResets.note(["wentAhead"]), SessionResets.note({ source: "wake" }),
        SessionResets.note({ source: "wentAhead" })))
    ]).toEqual([null, null, null, null]);
  });
});
