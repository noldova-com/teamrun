/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";

describe("HistoryComponent with the work of other chats' messages on one closed line", () => {
  const line = "nol-teamrun-work-line .work-words";
  const shown = "4 messages from Bob, Alice · 12:01–12:04 PM";
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["ok"]);
  });

  afterEach(() => feed.release());

  const fill = (before: number, after: number): void => {
    for (let index = 0; index < before; index++)
      feed.own("Before.", 0);
    feed.from("Bob", "First.", 1).replyWith(LineSteps.all, 1).from("Alice", "Second.", 2).replyWith([...LineSteps.all, SampleData.detail(5, DetailKind.Text, "Done.")], 2)
      .from("Bob", "Third.", 3).replyWith(LineSteps.ran, 3).from("Alice", "Fourth.", 4);
    for (let index = 0; index < after; index++)
      feed.own("After.", 5);
  };

  it("counts five messages under one Alice as five", async () => {
    for (let minute = 1; minute <= 5; minute++)
      feed.from("Alice", `Message ${String(minute)}.`, minute);
    await feed.openAsync();

    expect(feed.shownTexts(line)).toEqual(["5 messages from Alice · 12:01–12:05 PM"]);
  });

  it.each(["32rem", "26rem"])("drops a long line's time first, then shortens its names, and keeps its count whole in a chat %s wide", async width => {
    feed.view.element().style.width = width;
    for (const [minute, name] of ["Bartholomew Featherstonehaugh", "Alexandria of the second team", "Maximilian Montgomery-Wolfe", "Bob", "Alice"].entries())
      feed.from(name, "Hello.", minute + 1);
    await feed.openAsync();
    const words = feed.all("nol-teamrun-work-line .work-words")[0]?.getBoundingClientRect() ?? new DOMRect();
    const box = (selector: string): DOMRect => feed.all(`nol-teamrun-work-line ${selector}`)[0]?.getBoundingClientRect() ?? new DOMRect();
    const names = feed.all("nol-teamrun-work-line .work-names")[0];

    expect([box(".work-time").top >= words.bottom, feed.all("nol-teamrun-work-line .work-fixed")[0]?.textContent, box(".work-fixed").right <= words.right])
      .toEqual([true, "5 messages from ", true]);
    expect((names?.scrollWidth ?? 0) <= (names?.clientWidth ?? 0) + 1).toBe(true);
  });

  it.each([0, 1, 2, 3, 4, 5, 6, 7])("shows the same count, names and times when the later page comes first, cut %s rows into the line", async cut => {
    feed.holdEarlier();
    fill(49, 43 + cut);
    feed.view.element().style.height = "12000px";
    await feed.openAsync();
    await feed.readEarlierAsync();

    expect(feed.shownTexts(line)).toEqual([shown]);
  });

  it.each([0, 1, 2, 3, 4, 5, 6, 7])("shows the same count, names and times when the earlier page comes first, cut %s rows into the line", async cut => {
    fill(60, 120);
    await feed.openAsync();
    await feed.showAsync(60 - Resources.messagePageSize + cut, "Before");

    expect(feed.shownTexts(line)).toEqual([shown]);
  });
});
