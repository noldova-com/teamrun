/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { KitMessage } from "./kit-message.fixture";
import { PartReadError } from "./part-read-error.fixture";
import { ShownReplies } from "./shown-replies.fixture";

describe("KitMessage", () => {
  const replies = new ShownReplies();

  afterEach(() => replies.removeAll());

  it("measures the gap from a kit message's top to its blocks, and reads whether it is a continuation", () => {
    const reply = replies
      .show("<nol-message class=\"nol-message-continuation\" style=\"display: block; padding-top: 12px\"><div class=\"nol-message-main\">Text</div></nol-message>");

    expect([KitMessage.gapAboveBlocksOf(reply), KitMessage.isContinuation(reply)]).toEqual([12, true]);
  });

  it("fails rather than measuring when the reply, its kit message or the message's blocks aren't there", () => {
    const empty = replies.show("<p>Text</p>");
    const headless = replies.show("<nol-message><p>Text</p></nol-message>");

    expect(() => KitMessage.gapAboveBlocksOf(undefined)).toThrow(PartReadError);
    expect(() => KitMessage.isContinuation(empty)).toThrow(PartReadError);
    expect(() => KitMessage.gapAboveBlocksOf(headless)).toThrow(PartReadError);
  });
});
