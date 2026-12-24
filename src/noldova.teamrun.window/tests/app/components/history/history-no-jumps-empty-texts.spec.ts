/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";
import { userEvent } from "vitest/browser";

import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with texts that change while a person reads", () => {
  const woke = new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, SampleData.timestamp);
  const thought = new MessageDetail(0, DetailKind.Reasoning, "Nothing to answer here.", null, SampleData.timestamp);
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false);
    for (let minute = 0; minute < 8; minute++)
      feed.own("Go.", minute).reply("A long answer. ".repeat(60), minute);
  });

  afterEach(() => feed.release());

  describe.each([["every step folded", false], ["only the last text shown", true]])("with %s", (_, isLastTextOnly) => {
    beforeEach(() => feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).set(Resources.emptyRepliesSetting, ["."]));

    it.each([["at the end", false, false], ["at the end after a step", false, true],
      ["scrolled up", true, false], ["scrolled up after a step", true, true]])(
      "never shows a period a reply streams, and moves nothing a person reads as the reply ends, %s", async (_place, isUp, hasStep) => {
        await feed.from("Bob", "Any news?", 9).openAsync();
        const step = new MessageDetail(1, DetailKind.Command, "> npm test\nPassed.", { tool: "Bash", toolUseId: "b3" }, SampleData.timestamp);
        const before = hasStep ? [thought, step] : [thought];
        await feed.putAsync(17, "m16", before, MessageStatus.Running, 9);
        await feed.scrollToEndAsync();
        if (isUp)
          await feed.scrollByAsync(-250);
        const period = new WatchedPart("period", () => feed.all(".nol-markdown-view, .activity-step-title").find(t => t.textContent.trim() === "."));
        const parts = [period, isUp ? new WatchedPart("read", () => feed.all("[data-message-id=m15] .nol-markdown-view")[0])
          : new WatchedPart("end", () => feed.all(".nol-virtual-list-rows")[0], true)];
        const whole = [...before, SampleData.detail(before.length, DetailKind.Text, ".")];
        const moments = [
          await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(17, "m16", whole, MessageStatus.Running, 9)),
          await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(17, "m16", whole, MessageStatus.Completed, 9))
        ];

        const still = ["period never shows", isUp ? "read 0 px" : "end 0 px"];
        expect(moments).toEqual([still, still]);
      });
  });

  it.each([["every step folded", false, false], ["only the last text", false, true], ["every step folded", true, false], ["only the last text", true, true]])(
    "%s: a finished task's reply that thinks and answers with a period moves only by its line's row, less the gap the last row gives up, as it starts, and back as the name row takes that line in, with the live step %s", async (_, hasLiveStep, isLastTextOnly) => {
      await feed.set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLiveStepSetting, hasLiveStep)
        .set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Build it.", 9).replyWithStep("The build is done.", 9).openAsync();
      await feed.scrollToEndAsync();
      const details = [woke, new MessageDetail(1, DetailKind.Reasoning, "Nothing to answer here.", null, SampleData.timestamp),
        SampleData.detail(2, DetailKind.Text, ".")];
      const parts = [new WatchedPart("line", () => feed.all(".activity-line").at(-1)),
        new WatchedPart("text", () => feed.all("[data-message-id=m17] .nol-message-header")[0])];
      const heightOf = (selector: string): number => Required.of(feed.all(selector)[0]).getBoundingClientRect().height;
      const asLast = heightOf("[data-message-id=m17]");
      const starting = await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(18, "m17", details.slice(0, 2), MessageStatus.Running, 9));
      const room = Math.round(heightOf("nol-teamrun-work-line") - (asLast - heightOf("[data-message-id=m17]")));
      const moments = [
        await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(18, "m17", details, MessageStatus.Running, 9)),
        await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(18, "m17", details, MessageStatus.Completed, 9))
      ];

      const moved = [`line ${room.toFixed(1)} px`, `text ${room.toFixed(1)} px`];
      const still = ["line 0 px", "text 0 px"];
      expect(starting).toEqual(moved);
      expect(moments).toEqual([still, isLastTextOnly ? moved : still]);
      expect(feed.messageIds().at(-1)).toBe("m17");
    });

  it("moves nothing as a person points at the last line, opens it and closes it", async () => {
    await feed.from("Bob", "Any news?", 9).reply("", 9).openAsync();
    await feed.scrollToEndAsync();
    const line = Required.of(feed.all(".work-open")[0]);
    line.dataset["testid"] = "last-line";
    const parts = [new WatchedPart("line", () => line),
      new WatchedPart("read", () => feed.all("[data-message-id=m15] .nol-markdown-view")[0])];
    const moments = [
      await PartShifts.duringAsync(feed.view, parts, () => userEvent.hover(line)),
      await PartShifts.duringAsync(feed.view, parts, () => feed.clickAsync(".work-open")),
      await PartShifts.duringAsync(feed.view, parts, () => feed.clickAsync(".work-open"))
    ];

    expect(moments).toEqual([1, 2, 3].map(() => ["line 0 px", "read 0 px"]));
  });

  it.each([["at the end", false], ["scrolled up", true]])("moves nothing but to make room as a row comes after the last line, %s", async (_, isUp) => {
    await feed.from("Bob", "Any news?", 9).reply("", 9).openAsync();
    await feed.scrollToEndAsync();
    if (isUp)
      await feed.scrollByAsync(-250);
    const parts = [isUp ? new WatchedPart("read", () => feed.all("[data-message-id=m15] .nol-markdown-view")[0])
      : new WatchedPart("end", () => feed.all(".nol-virtual-list-rows")[0], true)];
    const moments = [
      await PartShifts.duringAsync(feed.view, parts, () => feed.from("Alice", "Mine too?", 10).receiveAsync()),
      await PartShifts.duringAsync(feed.view, parts, () => feed.own("And mine?", 11).receiveAsync())
    ];

    expect(moments).toEqual([1, 2].map(() => [isUp ? "read 0 px" : "end 0 px"]));
  });

  it("keeps the row a person reads in place in every frame as the empty texts change", async () => {
    for (let minute = 8; minute < 12; minute++)
      feed.from("Bob", "First.", minute).thought(".", minute).from("Alice", "Second?", minute).reply(".", minute);
    feed.own("Here.", 13).reply("A long answer. ".repeat(400), 13);
    await feed.set(Resources.emptyRepliesSetting, ["."]).openAsync();
    await feed.scrollToAsync("m33", 100);
    const parts = [new WatchedPart("read", () => feed.all("[data-message-id=m33] .nol-markdown-view")[0])];
    const moments = [
      await PartShifts.duringAsync(feed.view, parts, () => feed.changeAsync(Resources.emptyRepliesSetting, [])),
      await PartShifts.duringAsync(feed.view, parts, () => feed.changeAsync(Resources.emptyRepliesSetting, ["."]))
    ];

    expect(moments).toEqual([["read 0 px"], ["read 0 px"]]);
  });
});
