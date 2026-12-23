/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageStatus } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";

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

  it.each(["29.5rem", "23.5rem"])("drops a long line's time first, then shortens its names, and keeps its count whole in a chat %s wide", async width => {
    feed.view.element().style.width = width;
    for (const [minute, name] of ["Bartholomew Featherstonehaugh", "Alexandria of the second team", "Maximilian Montgomery-Wolfe", "Bob", "Alice"].entries())
      feed.from(name, "Hello.", minute + 1);
    await feed.openAsync();
    const words = box(".work-words");

    expect([box(".work-time").top >= words.bottom, feed.all("nol-teamrun-work-line .work-fixed")[0]?.textContent, box(".work-fixed").right <= words.right,
      feed.all("nol-teamrun-work-line .work-names")[0]?.textContent?.endsWith(Resources.cutNamesMark)]).toEqual([true, "5 messages from ", true, true]);
  });

  it.each([["Bob", "Alice"], ["W", "Li"], ["Bartholomew Featherstonehaugh", "Alexandria of the second team"]]
    .flatMap(names => ["nothing", "a check", "sent messages", "sent messages and a working reply", "a check and a working reply"]
      .map(beside => [names, beside] as const)))(
    "shortens one part at a time, the names first, so a line of %s with %s never shows two marks of a cut", async (names, beside) => {
      const last = names.length * 2 + 1;
      for (const [index, name] of names.entries()) {
        feed.from(name, "Hello.", index + 1);
        if (beside !== "nothing")
          feed.replyWith(beside.startsWith("sent") ? LineSteps.timed(LineSteps.all, index + 1) : [], index + 1);
      }
      if (beside.endsWith("working reply"))
        feed.from("Carol", "And now?", 4).put(last, `m${String(last - 1)}`, LineSteps.timed(LineSteps.ran, 4), MessageStatus.Running, 4);
      await feed.openAsync();
      const faults: string[] = [];
      const endings = new Set<string>();
      for (let width = 640; width >= 200; width -= 10) {
        feed.view.element().style.width = `${String(width)}px`;
        await feed.view.settleAsync();
        const label = Required.of(feed.all(".work-head .sent-toggle")[0]).getBoundingClientRect();
        const shown = feed.all(".work-head :is(.work-names, .work-fixed)")
          .filter(t => t.getBoundingClientRect().width > 0 && t.getBoundingClientRect().top < label.bottom - 1 && t.textContent !== "");
        const cut = shown.filter(t => t.scrollWidth > t.clientWidth || t.textContent.endsWith(Resources.cutNamesMark));
        const areNamesShown = shown.some(t => t.classList.contains("work-names"));
        const isFromShown = Required.of(feed.all(".work-from")[0]).getBoundingClientRect().width > 0;
        endings.add(cut.map(t => t.className).join());
        if (cut.length > 1 || areNamesShown !== isFromShown || areNamesShown && cut.some(t => t.className !== "work-names"))
          faults.push(`${String(width)}: ${shown.map(t => `${t.textContent} ${String(t.scrollWidth)}/${String(t.clientWidth)}`).join(" + ")}`);
      }

      expect(faults).toEqual([]);
      expect(endings).toContain("");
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
