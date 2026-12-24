/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ResetNote } from "../../../src/app/models/reset-note";

describe("ResetNote", () => {
  it("keeps what the row says about a reset, and what the provider said only where it is given", () => {
    const notes = [new ResetNote("Done."), new ResetNote("The reset didn't work.", "Codex said: Try again later.")];

    expect(notes.map(t => [t.text, t.detail])).toEqual([["Done.", null], ["The reset didn't work.", "Codex said: Try again later."]]);
  });
});
