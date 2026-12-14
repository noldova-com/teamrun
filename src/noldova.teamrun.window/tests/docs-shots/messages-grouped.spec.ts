/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { MarkdownWait } from "../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../fixtures/other-chats-feed.fixture";
import { Required } from "../fixtures/required.fixture";
import { Wait } from "../fixtures/wait.fixture";

describe("the messages page's docs shot of a group of messages from other chats and a check", () => {
  let feed: OtherChatsFeed;

  beforeEach(() => DocsShot.showColumn());

  afterEach(() => {
    DocsShot.hideColumn();
    feed.release();
  });

  it("shows three messages folded into one line, the answered one above its reply, and an empty reply as a check, in light and dark", async () => {
    feed = new OtherChatsFeed("426px", "Trail notes").from("Bob", "The Ridge loop is closed until Friday.", 2).from("Carol", "Car park B opens at seven.", 3)
      .from("Alice", "Is the lake detour marked?", 3).reply("Yes, the lake detour is marked from the north car park.", 3).from("Bob", "Thanks, that's all for today.", 5).reply("", 5);
    feed.view.element().style.zoom = "2";
    await feed.openAsync();

    await Wait.until(() => expect(feed.outline()).toEqual(["2 messages from Bob, Carol · 12:02 PM–12:03 PM", "From Alice | 12:03 PM",
      "Lead | 12:03 PM | Yes, the lake detour is marked from the north car park.", "From Bob | 12:05 PM | check"]), MarkdownWait.coldImport);
    await DocsShot.takeAsync("messages-grouped", Required.of(feed.all(".nol-virtual-list-rows")[0]));
  });
});
