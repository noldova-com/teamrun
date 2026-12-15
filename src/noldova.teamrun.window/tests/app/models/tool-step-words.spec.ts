/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ToolStepWords } from "../../../src/app/models/tool-step-words";

describe("ToolStepWords", () => {
  it("keeps a tool step's words for running and done, and says what couldn't be done", () => {
    const words = new ToolStepWords("Listing the chats", "Listed the chats", "list the chats");

    expect([words.running, words.done, words.failed]).toEqual(["Listing the chats", "Listed the chats", "Couldn't list the chats"]);
  });
});
