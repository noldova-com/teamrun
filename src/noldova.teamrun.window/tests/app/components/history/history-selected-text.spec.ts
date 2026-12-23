/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with text selected across messages", () => {
  let feed: OtherChatsFeed;

  afterEach(() => {
    getSelection()?.removeAllRanges();
    feed.release();
  });

  it("selects the words of a person's message and a reply, with their code and lists, and no icon name or avatar letter", async () => {
    feed = new OtherChatsFeed().own("Run this:\n\n```\nnpm ci\nnpm test\n```\n\n- first\n- second", 0)
      .reply("It ran:\n\n```\n12 passed\n0 failed\n```\n\n- no errors\n- no warnings\n\nAll done.", 1)
      .own("Thank you.", 2);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all("nol-teamrun-history-message li")).toHaveLength(4), MarkdownWait.coldImport);
    expect(feed.all(".material-symbols-rounded").map(t => t.textContent.trim())).toContain("content_copy");
    expect(feed.all("nol-avatar").map(t => t.textContent.trim())).toContain("L");
    const messages = feed.all("nol-teamrun-history-message");
    const last = Required.of(messages.at(-1));
    const selection = Required.of(getSelection());

    selection.setBaseAndExtent(Required.of(messages[0]), 0, last, last.childNodes.length);

    const lines = selection.toString().split("\n").map(t => t.trim());
    expect(lines.filter(t => t !== "" && !/^\d{1,2}:\d{2}/.test(t))).toEqual([
      "Run this:", "npm ci", "npm test", "first", "second",
      "Lead", "It ran:", "12 passed", "0 failed", "no errors", "no warnings", "All done.",
      "Thank you."
    ]);
  });
});
