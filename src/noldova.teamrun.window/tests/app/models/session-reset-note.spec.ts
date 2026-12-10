/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { SessionResetNote } from "../../../src/app/models/session-reset-note";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("SessionResetNote", () => {
  const message = (author: MessageAuthor, ...details: readonly MessageDetail[]): Message =>
    new Message("m1", "c1", 0, author, null, MessageStatus.Completed, details, null, SampleData.timestamp, null, SampleData.timestamp);
  const note = (payload: JsonValue, kind: DetailKind = DetailKind.Note): MessageDetail =>
    new MessageDetail(0, kind, "Context reset.", payload, SampleData.timestamp);
  const reset = (fields: Readonly<Record<string, JsonValue>>): JsonValue => ({ source: "sessionReset", ...fields });

  it("reads whose session a TeamRun divider reset, who reset it and when, and a missing or unreadable name as none", () => {
    expect([
      SessionResetNote.of(message(MessageAuthor.TeamRun, note(reset({ teammateName: "Alice", byName: "Bob" })))),
      SessionResetNote.of(message(MessageAuthor.TeamRun, note(reset({ teammateName: null })))),
      SessionResetNote.of(message(MessageAuthor.TeamRun, note(reset({ teammateName: 4, byName: false }))))
    ]).toEqual([
      new SessionResetNote("Alice", "Bob", SampleData.timestamp),
      new SessionResetNote(null, null, SampleData.timestamp),
      new SessionResetNote(null, null, SampleData.timestamp)
    ]);
  });

  it("reads no divider from a message of another author, or from a detail that isn't a reset note", () => {
    expect([
      SessionResetNote.of(message(MessageAuthor.User, note(reset({ teammateName: "Alice" })))),
      SessionResetNote.of(message(MessageAuthor.TeamRun)),
      SessionResetNote.of(message(MessageAuthor.TeamRun, note(reset({ teammateName: "Alice" }), DetailKind.Text))),
      SessionResetNote.of(message(MessageAuthor.TeamRun, note(null), note(["sessionReset"]), note({ source: "wake" })))
    ]).toEqual([null, null, null, null]);
  });
});
