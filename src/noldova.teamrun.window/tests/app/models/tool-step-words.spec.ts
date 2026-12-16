/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ToolStepWords } from "../../../src/app/models/tool-step-words";

describe("ToolStepWords", () => {
  it("keeps a tool step's words for running and done, and says what couldn't be done and what a request asks for", () => {
    const words = new ToolStepWords("Listing the chats", "Listed the chats", "list the chats");

    expect([words.running, words.done, words.failed, words.asked]).toEqual(["Listing the chats", "Listed the chats", "Couldn't list the chats",
      "List the chats"]);
  });
});
