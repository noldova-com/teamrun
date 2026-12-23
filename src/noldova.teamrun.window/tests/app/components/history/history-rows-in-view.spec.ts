/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";

describe("HistoryComponent's rows in view, in a chat with many messages from other chats", () => {
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed();
  });

  afterEach(() => feed.release());

  const inView = (): readonly HTMLElement[] => {
    const box = Required.of(feed.view.viewport()).getBoundingClientRect();
    return feed.all("[data-nol-row]").filter(t => {
      const { top, bottom, height } = t.getBoundingClientRect();
      return height > 0 && bottom > box.top && top < box.bottom;
    });
  };
  const emptyInView = (): readonly string[] => inView().filter(t => t.style.height !== String.empty).map(t => String(t.dataset["nolRow"]));

  it.each([12, 20])("draws every row in view as the chat opens, as a group of 99 messages after %i groups opens and as it closes again", async groups => {
    const names = ["Bob", "Carol", "Dave"] as const;
    for (let group = 0; group < groups; group++) {
      feed.own(`Question ${String(group)}.`, group).reply(`Answer ${String(group)}.`, group);
      for (let row = 0; row < 100; row++)
        feed.from(names[row % 3] ?? names[0], `Report ${String(row)}.`, group);
    }
    feed.own("Build it.", 50).reply("Built.", 50);
    for (let row = 0; row < 99; row++)
      feed.from(names[row % 3] ?? names[0], `Last report ${String(row)}.`, 60 + row);

    await feed.openAsync();
    await feed.scrollToEndAsync();
    const closed = inView().length;
    const empty = [emptyInView()];
    await feed.clickAsync(".work-open", feed.all(".work-open").length - 1);
    empty.push(emptyInView());
    await feed.clickAsync(".work-open", feed.all(".work-open").length - 1);
    empty.push(emptyInView());

    expect(empty).toEqual([[], [], []]);
    expect([closed > 1, inView().length > 1]).toEqual([true, true]);
  }, 60_000);
});
