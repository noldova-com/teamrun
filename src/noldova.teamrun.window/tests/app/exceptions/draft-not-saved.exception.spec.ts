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
    new CloseNoteCase(["A"], [], [], "Your unsent message in “A” isn't saved yet. Wait a moment, then close again."),
    new CloseNoteCase(["A", "B"], [], [], "Your unsent messages in “A” and “B” aren't saved yet. Wait a moment, then close again."),
    new CloseNoteCase([], ["A"], [], "Your unsent message in “A” couldn't be saved. Copy its text if you need it, or close again to try once more."),
    new CloseNoteCase([], ["A", "B", "C"], [], "Your unsent messages in “A”, “B”, and “C” couldn't be saved. Copy their text if you need it, or close again to try once more."),
    new CloseNoteCase([], [], ["A"], "You're still editing a message in “A”. Save or cancel the edit, then close again."),
    new CloseNoteCase(["D"], [], ["B", "C"], "Your unsent message in “D” isn't saved yet. Wait a moment, then close again. " +
      "You're still editing messages in “B” and “C”. Save or cancel the edits, then close again.")
  ])("names the chats that keep the window open and says why: $note", ({ waiting, failed, edited, note }) => {
    const exception = new DraftNotSavedException(waiting, failed, edited);

    expect([exception.name, exception.message]).toEqual(["DraftNotSavedException", note]);
  });
});
