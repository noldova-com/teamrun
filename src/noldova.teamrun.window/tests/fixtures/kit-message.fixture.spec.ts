/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { KitMessage } from "./kit-message.fixture";
import { PartReadError } from "./part-read-error.fixture";

describe("KitMessage", () => {
  const shown: HTMLElement[] = [];

  afterEach(() => shown.splice(0).forEach(t => t.remove()));

  function replyWith(html: string): HTMLElement {
    const reply = document.body.appendChild(document.createElement("div"));
    shown.push(reply);
    reply.innerHTML = html;
    return reply;
  }

  it("measures the gap from a kit message's top to its blocks, and reads whether it is a continuation", () => {
    const reply = replyWith("<nol-message class=\"nol-message-continuation\" style=\"display: block; padding-top: 12px\"><div class=\"nol-message-main\">Text</div></nol-message>");

    expect([KitMessage.gapAboveBlocksOf(reply), KitMessage.isContinuation(reply)]).toEqual([12, true]);
  });

  it("fails rather than measuring when the reply, its kit message or the message's blocks aren't there", () => {
    const empty = replyWith("<p>Text</p>");
    const headless = replyWith("<nol-message><p>Text</p></nol-message>");

    expect(() => KitMessage.gapAboveBlocksOf(undefined)).toThrow(PartReadError);
    expect(() => KitMessage.isContinuation(empty)).toThrow(PartReadError);
    expect(() => KitMessage.gapAboveBlocksOf(headless)).toThrow(PartReadError);
  });
});
