/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserStepWords } from "../../../src/app/models/browser-step-words";

describe("BrowserStepWords", () => {
  it("keeps a browser step's words for done, doing and undone", () => {
    const words = new BrowserStepWords("Opened", "Opening", "Open");

    expect([words.done, words.doing, words.undone]).toEqual(["Opened", "Opening", "Open"]);
  });
});
