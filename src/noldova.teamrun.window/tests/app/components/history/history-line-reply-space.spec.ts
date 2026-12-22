/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, type MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { RowFrames } from "../../../fixtures/row-frames.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with a reply under a group's row", () => {
  const words = "The last change is merged, and the version's pull request opens as soon as its step on the Linux machine ends. ".repeat(3).trim().split(" ");
  const nameRow = ".name-work .activity-toggle";
  const groupRow = "nol-teamrun-work-line .work-open";
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true);
  });

  afterEach(() => {
    SizedChat.paint(TextSizeCase.default);
    feed.release();
  });

  const saying = (count: number): readonly MessageDetail[] => [...LineSteps.timed(LineSteps.ran, 1),
    ...count === 0 ? [] : [SampleData.detail(3, DetailKind.Text, words.slice(0, count).join(" "))]];
  const chat = (): OtherChatsFeed => {
    feed.own("Go.", 0);
    for (let index = 0; index < 6; index++)
      feed.reply("An earlier answer. ".repeat(20), 0);
    return feed.from("Bob", "The change is ready.", 1);
  };
  const rowOf = (id: string): HTMLElement => Required.of(Required.of(feed.all(`nol-teamrun-history-message[data-message-id=${id}]`)[0]).closest<HTMLElement>(Resources.listRowSelector));
  const spaceUnder = (id: string): number => {
    const row = rowOf(id);
    return row.getBoundingClientRect().bottom - Math.max(...[...row.querySelectorAll(".nol-markdown-view p")].map(t => t.getBoundingClientRect().bottom));
  };
  const isInLine = (id: string): boolean => Required.of(feed.all(`nol-teamrun-history-message[data-message-id=${id}]`)[0]).classList.contains("in-work-line");
  const readyAsync = (): Promise<void> => Wait.until(() => expect(feed.view.element().textContent).toContain("The last change is merged"), MarkdownWait.coldImport);

  it.each([12, 13, 18].flatMap(size => [true, false].flatMap(isLastTextOnly => [true, false].map(isFirst => ({ size, isLastTextOnly, isFirst })))))(
    "keeps the reply's space to the person's message as its group opens, at $size px, with only the last text shown: $isLastTextOnly, first under its name: $isFirst",
    async ({ size, isLastTextOnly, isFirst }) => {
      feed.set(Resources.showLastTextOnlySetting, isLastTextOnly);
      SizedChat.paint(TextSizeCase.default.withMessage(size));
      const at = (isFirst ? feed.own("Go.", 0).from("Bob", "The change is ready.", 1) : chat()).count();
      await feed.put(at, `m${at - 1}`, saying(words.length), MessageStatus.Completed, 1).own("Is it in the next release?", 2).openAsync();
      await readyAsync();
      const spaces = [spaceUnder(`m${at}`)];
      for (const button of [nameRow, groupRow].map(t => `${t}[aria-expanded=false]`).filter((_, index) => index === 1 || isLastTextOnly)) {
        await feed.clickAsync(button);
        spaces.push(spaceUnder(`m${at}`));
      }

      expect(spaces).toEqual(spaces.map(() => expect.closeTo(Required.of(spaces[0]), 1)));
      expect([feed.all(`${groupRow}[aria-expanded=true]`).length, Required.of(spaces[0]) > size / 2]).toEqual([1, true]);
    });

  it.each([12, 13, 18].flatMap(size => ["another teammate's reply", "the end of the chat"].map(next => ({ size, next }))))(
    "keeps the space of a closed group under its reply, before $next, at $size px", async ({ size, next }) => {
      SizedChat.paint(TextSizeCase.default.withMessage(size));
      chat().put(8, "m7", saying(words.length), MessageStatus.Completed, 1);
      if (next === "another teammate's reply")
        feed.put(9, "m0", [SampleData.detail(0, DetailKind.Text, "I build the rest.")], MessageStatus.Completed, 2, "Dana");
      await feed.openAsync();
      await readyAsync();
      const closed = [isInLine("m8"), spaceUnder("m8")];

      await feed.clickAsync(nameRow);

      expect(closed).toEqual([false, expect.closeTo(spaceUnder("m8"), 1)]);
      expect([isInLine("m8"), RowFrames.faultsIn(Required.of(feed.view.viewport()))]).toEqual([true, []]);
    });

  it.each([...[12, 13, 18].map(size => ({ size, opens: true })), { size: 13, opens: false }].flatMap(t => [0, 120].map(up => ({ ...t, up }))))(
    "draws no row over another while a reply that waited above the person's answered message starts, grows and ends, at $size px, $up px up, opened $opens",
    async ({ size, up, opens }) => {
      SizedChat.paint(TextSizeCase.default.withMessage(size));
      await chat().put(8, "m7", [], MessageStatus.Pending, 1).own("Is it in the next release?", 2).reply("Yes, it is.", 2).openAsync();
      await feed.scrollToEndAsync();
      await feed.scrollByAsync(-up);
      const viewport = Required.of(feed.view.viewport());
      const frames = new RowFrames(viewport);
      try {
        await feed.putAsync(8, "m7", [], MessageStatus.Running, 1);
        for (let count = 0; count < words.length; count += 12) {
          await feed.putAsync(8, "m7", saying(count), MessageStatus.Running, 1);
          if (opens && count === 12)
            await feed.clickAsync(groupRow);
        }
        await feed.putAsync(8, "m7", saying(words.length), MessageStatus.Completed, 1);
        if (opens)
          await feed.clickAsync(nameRow);
      }
      finally {
        await frames.stopAsync();
      }
      await readyAsync();
      const ended = spaceUnder("m8");
      const inLine = isInLine("m8");
      await feed.clickAsync(nameRow);

      expect([[...frames.faults], inLine, isInLine("m8")]).toEqual([[], opens, !opens]);
      expect(frames.count).toBeGreaterThan(words.length / 12);
      expect(ended).toBeCloseTo(spaceUnder("m8"), 1);
    });

  it("finds a row that another one is drawn over, and a text past its row's end", async () => {
    await chat().put(8, "m7", saying(words.length), MessageStatus.Completed, 1).own("Is it in the next release?", 2).openAsync();
    await readyAsync();
    const viewport = Required.of(feed.view.viewport());
    const row = rowOf("m8");

    row.style.marginBottom = "-20px";
    const over = RowFrames.faultsIn(viewport);
    row.style.marginBottom = "";
    row.style.height = "10px";

    expect(over).toEqual(["row 8 is under the next one"]);
    expect(RowFrames.faultsIn(viewport)).toEqual([expect.stringContaining("row 8 ends above its ")]);
  });
});
