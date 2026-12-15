/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DraftNotSavedException } from "../../../src/app/exceptions/draft-not-saved.exception";
import { CloseNoteCase } from "../../fixtures/close-note-case.fixture";

describe("DraftNotSavedException", () => {
  it.each([
    new CloseNoteCase(["A"], ["The disk is full."],
      "Your unsent message in “A” couldn't be saved. The disk is full. Copy its text if you need it, then close again to quit without it."),
    new CloseNoteCase(["A", "B", "C"], ["disk full", "You're still editing a waiting message."],
      "Your unsent messages in “A”, “B”, and “C” couldn't be saved. Disk full. You're still editing a waiting message. Copy their text if you need it, then close again to quit without them.")
  ])("names the chats, says why they aren't saved and how to quit: $note", ({ titles, reasons, note }) => {
    const cause = new Error("lost");
    const exception = new DraftNotSavedException(titles, reasons, cause);

    expect([exception.name, exception.message, exception.cause]).toEqual(["DraftNotSavedException", note, cause]);
  });
});
