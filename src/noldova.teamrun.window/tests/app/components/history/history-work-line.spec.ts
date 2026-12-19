/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../../../src/resources";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";

describe("HistoryComponent with the work of other chats' messages on one closed line", () => {
  const shown = "4 messages from Bob, Alice · 12:01–12:04 PM";
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["ok"]);
  });

  afterEach(() => feed.release());

  const lines = (): readonly string[] => feed.all("nol-teamrun-work-line .work-words").map(t => [...t.children].map(part => part.textContent).join(" "));
  const box = (selector: string): DOMRect => feed.all(`nol-teamrun-work-line ${selector}`)[0]?.getBoundingClientRect() ?? new DOMRect();

  const held = (): readonly number[] => feed.view.store().historyOf("c1")?.held.map(t => t.sequence) ?? [];
  const range = (start: number, end: number): readonly number[] => Array.from({ length: end - start }, (_, index) => start + index);

  const fill = (before: number, after: number): void => {
    for (let index = 0; index < before; index++)
      feed.own("Before.", 0);
    feed.from("Bob", "First.", 1).from("Alice", "Second.", 2).from("Bob", "Third.", 3).from("Alice", "Fourth.", 4);
    for (let index = 0; index < after; index++)
      feed.own("After.", 5);
  };

  it("counts five messages under one Alice as five", async () => {
    for (let minute = 1; minute <= 5; minute++)
      feed.from("Alice", `Message ${String(minute)}.`, minute);
    await feed.openAsync();

    expect(lines()).toEqual(["5 messages from Alice · 12:01–12:05 PM"]);
  });

  it.each(["32rem", "26rem"])("drops a long line's time first, then shortens its names, and keeps its count whole in a chat %s wide", async width => {
    feed.view.element().style.width = width;
    for (const [minute, name] of ["Bartholomew Featherstonehaugh", "Alexandria of the second team", "Maximilian Montgomery-Wolfe", "Bob", "Alice"].entries())
      feed.from(name, "Hello.", minute + 1);
    await feed.openAsync();
    const words = box(".work-words");

    expect([box(".work-time").top >= words.bottom, feed.all("nol-teamrun-work-line .work-fixed")[0]?.textContent, box(".work-fixed").right <= words.right,
      feed.all("nol-teamrun-work-line .work-names")[0]?.textContent?.endsWith(Resources.cutNamesMark)]).toEqual([true, "5 messages from ", true, true]);
  });

  it.each([0, 1, 2, 3, 4, 5, 6, 7])("shows the same count, names and times when the later page comes first, cut %s rows into the line", async cut => {
    feed.holdEarlier();
    fill(49, 43 + cut);
    await feed.openAsync();
    await feed.showAsync(53, "After");
    const first = held();
    await feed.readEarlierAsync();

    expect([first, held(), lines()]).toEqual([range(46 + cut, 96 + cut), range(0, 96 + cut), [shown]]);
  });

  it.each([0, 1, 2, 3])("shows the same count, names and times when the earlier page comes first, cut %s rows into the line", async cut => {
    const page = Resources.messagePageSize;
    feed.holdEarlier(t => t.start === page);
    fill(page - cut, page + 6 + cut);
    await feed.openAsync();
    await feed.showAsync(page - cut - 1, "Before");
    await feed.readsToAsync(0);
    const first = held();
    await feed.readEarlierAsync();

    expect([first, held(), lines()]).toEqual([[...range(0, page), ...range(page + 10, 2 * page + 10)], range(0, 2 * page + 10), [shown]]);
  });
});
