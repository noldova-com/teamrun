/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { TimeFormatService } from "../../../../src/app/services/time-format.service";
import { Resources } from "../../../../src/resources";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OrderedSteps } from "../../../fixtures/ordered-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with a later reply's time", () => {
  const picture = "![The trail](https://example.com/trail.png)";
  let feed: OtherChatsFeed;
  const rowOf = (id: string): HTMLElement => Required.of(feed.all(`[data-message-id=${id}]`)[0]);
  const timeOf = (id: string): HTMLElement => PartReads.one(rowOf(id), ".nol-message-gutter > .nol-message-time");
  const shown = (): readonly string[] => feed.all(".nol-message-gutter > .nol-message-time")
    .filter(t => getComputedStyle(t).opacity === "1" && getComputedStyle(t).visibility === "visible" && t.getBoundingClientRect().width > 0)
    .map(t => t.textContent.trim());
  const wordsOf = (time: HTMLElement): readonly DOMRect[] => {
    const range = document.createRange();
    range.selectNodeContents(time);
    return [...range.getClientRects()];
  };
  const overlaps = (times: readonly DOMRect[]): readonly string[] => feed
    .all(".nol-markdown-paragraph, .run-text, .name-text, .nol-message-author, .activity-step-title")
    .flatMap(t => {
      const range = document.createRange();
      range.selectNodeContents(t);
      return [...range.getClientRects()].some(u => times.some(v => u.left < v.right && u.right > v.left && u.top < v.bottom && u.bottom > v.top))
        ? [t.textContent] : [];
    });
  const rest = async (): Promise<void> => {
    await userEvent.hover(document.body, { position: { x: 1, y: 1 } });
    await feed.view.settleAsync();
  };
  const tops = (): readonly number[] => feed.all(".nol-message-content, .nol-message-header").map(t => Math.round(t.getBoundingClientRect().top));

  const capOf = (element: HTMLElement): number => {
    const measure = element.appendChild(document.createElement("i"));
    measure.style.cssText = "position: absolute; width: 1px; height: 1cap;";
    const { height } = measure.getBoundingClientRect();
    measure.remove();
    return height;
  };

  afterEach(() => feed.release());

  it("shows when each reply started even when the last message arrived before the other two", async () => {
    feed = new OtherChatsFeed("1200px").set(Resources.timeFormatSetting, "HH:mm")
      .own("Check the list.", 28).reply("First.", 29 + 58 / 60).reply("Second.", 30 + 6 / 60).reply("Third.", 30 + 9 / 60)
      .change(3, { createdAt: OtherChatsFeed.at(28 + 20 / 60) });
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".nol-message-continuation")).toHaveLength(2), MarkdownWait.coldImport);
    const time = (id: string): string => PartReads.one(rowOf(id), ".nol-message-time").textContent.trim();
    expect(["m0", "m1", "m2", "m3"].map(time)).toEqual(["12:28", "12:29", "12:30", "12:30"]);
    await feed.reopenAsync();
    await Wait.until(() => expect(time("m3")).toBe("12:30"));
  });

  it("shows the arrival time while waiting and the stop time below a reply that started after that arrival", async () => {
    feed = new OtherChatsFeed().set(Resources.timeFormatSetting, "HH:mm")
      .own("Check the list.", 29).reply("First.", 35).put(2, "m0", [], MessageStatus.Pending, 30);
    expect(TimeFormatService.messageTime(feed.messageAt(2))).toBe(OtherChatsFeed.at(30));
    feed.change(2, { status: MessageStatus.Cancelled, endedAt: OtherChatsFeed.at(36) });
    await feed.openAsync();
    const times = (): readonly string[] => ["m1", "m2"].map(id => PartReads.one(rowOf(id), ".nol-message-time").textContent.trim());
    await Wait.until(() => expect(times()).toEqual(["12:35", "12:36"]));
    await feed.reopenAsync();
    await Wait.until(() => expect(times()).toEqual(["12:35", "12:36"]));
  });

  it("groups replies by how far apart they started even when both waited", async () => {
    feed = new OtherChatsFeed("1200px").set(Resources.groupMinutesSetting, 10)
      .own("Check the list.", 19).reply("First.", 20).reply("Second.", 50).reply("Third.", 51)
      .change(2, { createdAt: OtherChatsFeed.at(21) }).change(3, { createdAt: OtherChatsFeed.at(45) });
    await feed.openAsync();
    await Wait.until(() => expect(rowOf("m3").textContent).toContain("Third."), MarkdownWait.coldImport);
    expect(["m1", "m2", "m3"].map(id => !Object.isNull(rowOf(id).querySelector(".nol-message-continuation")))).toEqual([false, false, true]);
  });

  it.each([["1200px", "HH:mm", true], ["1200px", "h:mm a", false], ["26rem", "HH:mm", false], ["26rem", "h:mm a", true]] as const)(
    "shows on the left while a reply is pointed at, only for that one, in %s as %s, over no text and moving nothing, with only the last text shown %s",
    async (width, format, isLastTextOnly) => {
      feed = new OtherChatsFeed(width).set(Resources.showLastTextOnlySetting, isLastTextOnly).set(Resources.timeFormatSetting, format)
        .own("Check the links.", 1).reply("They are right.", 1).reply("The second list is right too.", 3).reply("And the third one.", 4);
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(".nol-message-continuation")).toHaveLength(2), MarkdownWait.coldImport);
      await rest();
      const places = tops();
      const before = shown();
      await userEvent.hover(PartReads.one(rowOf("m2"), ".nol-markdown-paragraph"));
      await Wait.until(() => expect(shown()).toHaveLength(1));
      const words = wordsOf(timeOf("m2"));
      const text = Required.of(wordsOf(PartReads.one(rowOf("m2"), ".nol-markdown-paragraph"))[0]);
      const first = shown();

      expect([before, tops(), overlaps(words)]).toEqual([[], places, []]);
      expect(words).toHaveLength(width === "1200px" || format === "HH:mm" ? 1 : 2);
      expect(Math.min(...words.map(t => t.left))).toBeGreaterThanOrEqual(feed.view.element().getBoundingClientRect().left);
      expect(Math.abs(Required.of(words[0]).bottom - text.bottom)).toBeLessThan(5);
      await userEvent.hover(PartReads.one(rowOf("m3"), ".nol-markdown-paragraph"));
      await Wait.until(() => expect(shown()[0]).not.toBe(first[0]));
      expect(shown()).toHaveLength(1);
      await rest();
      expect(shown()).toEqual([]);
    });

  it.each([
    ["a step", [...OrderedSteps.ran(0, "Open the page", 3), OrderedSteps.said(2, "It opens.", 3)], ".run-toggle"],
    ["a picture", [OrderedSteps.said(0, `${picture}\n\nIt opens.`, 3)], ".nol-markdown-paragraph"],
    ["a card", [new MessageDetail(0, DetailKind.FileChange, "Changed files", { files: ["D:\\repo\\src.ts"], status: "completed", source: "workingTree",
      changes: [{ path: "D:\\repo\\src.ts", kind: "update", diff: "@@ -1 +1 @@\n-let a\n+let a;\n" }] }, OtherChatsFeed.at(3))], ".reply-files"]
  ] as const)("shows level with the first line of a reply that starts with %s", async (_, details, first) => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Check the links.", 1).reply("They are right.", 1).replyWith(details, 3);
    await feed.openAsync();
    await Wait.until(() => expect(rowOf("m2").querySelector(first)).not.toBeNull(), MarkdownWait.coldImport);
    await userEvent.hover(PartReads.one(rowOf("m2"), first));
    await Wait.until(() => expect(shown()).toHaveLength(1));
    const start = PartReads.one(rowOf("m2"), first).getBoundingClientRect();
    const time = timeOf("m2").getBoundingClientRect();

    expect([time.top >= start.top - 2, time.bottom <= start.top + 40]).toEqual([true, true]);
  });

  describe.each([
    ["goes on under a text", false, [OrderedSteps.said(0, "I check the pictures next.", 3)], ".nol-markdown-paragraph"],
    ["ended with its earlier text and step folded away", true, [OrderedSteps.said(0, "I check the pictures next.", 3), ...OrderedSteps.ran(1, "Open the page", 3),
      OrderedSteps.said(3, "They all load.", 6)], null],
    ["got the message before its first text", false, [OrderedSteps.said(0, "They all load.", 6)], ".nol-markdown-paragraph"],
    ["got the message before its first step", false, [...OrderedSteps.ran(0, "Open the page", 5), OrderedSteps.said(2, "They all load.", 6)], ".run-toggle"]
  ] as const)("beside a reply that %s", (_, isLastTextOnly, details, firstLine) => {
    it.each([[true, ThemeMode.Light], [true, ThemeMode.Dark], [false, ThemeMode.Light], [false, ThemeMode.Dark]] as const)(
      "shows level with the reply's own first line, with a steered message %s: %s", async (isSteered, mode) => {
        feed = new OtherChatsFeed("1200px").set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Check the links.", 1).reply("They are right.", 1)
          .replyWith(details, 3);
        if (isSteered)
          feed.steer("Skip the large ones.", 4, "m2");
        AppearanceFixture.apply(FixtureTheme.theme, mode);
        await feed.openAsync();
        await Wait.until(() => expect(rowOf("m2").textContent).toContain(Required.of(details.at(-1)).text), MarkdownWait.coldImport);
        await Wait.until(() => expect(rowOf("m2").querySelectorAll(".steered-message .nol-markdown-paragraph")).toHaveLength(isSteered ? 1 : 0));
        await feed.view.settleAsync();
        if (isSteered && (isLastTextOnly || Required.of(details.at(0)).createdAt >= OtherChatsFeed.at(4))) {
          const header = PartReads.one(rowOf("m2"), ":scope > nol-message .nol-message-header");
          await userEvent.hover(header);
          const time = PartReads.one(header, ".nol-message-time").getBoundingClientRect();
          const bounds = header.getBoundingClientRect();
          expect(time.width).toBeGreaterThan(0);
          expect([time.top >= bounds.top, time.bottom <= bounds.bottom, shown()]).toEqual([true, true, []]);
          return;
        }
        const own = Required.of([...rowOf("m2").querySelectorAll<HTMLElement>(".nol-message-part")]
          .find(t => t.closest(".steered-message") === null && t.querySelector(".steered-message") === null && t.getBoundingClientRect().height > 0));
        await userEvent.hover(own);
        await Wait.until(() => expect(shown()).toHaveLength(1));
        const line = (Object.isNull(firstLine) ? own : PartReads.one(own, firstLine)).getBoundingClientRect();
        const time = timeOf("m2").getBoundingClientRect();
        const named = [...rowOf("m2").querySelectorAll(".nol-message-part")].filter(t => t.querySelector(".steered-message") !== null)
          .flatMap(t => [t, ...t.querySelectorAll("*")]).filter(t => getComputedStyle(t).getPropertyValue("anchor-name").includes("--nol-teamrun-"));

        const middle = (line.top + line.bottom - time.top - time.bottom) / 2;
        const baseline = own.getBoundingClientRect().top + capOf(own) - time.bottom;

        expect(Math.abs(firstLine === ".run-toggle" ? middle : baseline)).toBeLessThan(0.15);
        expect(named).toEqual([]);
      });
  });

  it("shows for a reply still being written and for one under a line from another chat, and never beside a name row or a line that has its time", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .own("Check the links.", 1).reply("They are right.", 1).from("Bob", "And the pictures?", 3).reply("They are right too.", 3)
      .reply("All of them.", 4).put(5, "m0", [OrderedSteps.said(0, "Now the", 5)], MessageStatus.Running, 5);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all("[data-message-id=m5] .nol-markdown-paragraph")).toHaveLength(1), MarkdownWait.coldImport);
    const seen: number[] = [];
    for (const id of ["m1", "m3", "m4", "m5"]) {
      await userEvent.hover(PartReads.one(rowOf(id), ".nol-markdown-paragraph"));
      await feed.view.settleAsync();
      seen.push(shown().length);
    }

    expect(seen).toEqual([0, 0, 1, 1]);
  });

  it("shows for one reply at a time: the one pointed at, or without a pointer over a reply the one with the focus", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.timeFormatSetting, "HH:mm").own("Check the links.", 1).reply("They are right.", 1)
      .reply("See [the page](https://example.com/a).", 3).reply("And the third one.", 4);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all("[data-message-id=m2] a")).toHaveLength(1), MarkdownWait.coldImport);
    await rest();
    PartReads.one(rowOf("m2"), "a").focus();
    const focused = timeOf("m2").textContent.trim();
    const pointed = timeOf("m3").textContent.trim();
    const seen = [shown()];
    for (const id of ["m3", "m2", "m1"]) {
      await userEvent.hover(PartReads.one(rowOf(id), ".nol-markdown-paragraph"));
      await feed.view.settleAsync();
      seen.push(shown());
    }
    await rest();

    expect([...seen, shown()]).toEqual([[focused], [pointed], [focused], [], [focused]]);
  });

  it("shows while the pointer or the focus is on the reply itself, and not while it's on the person's message inside it", async () => {
    feed = new OtherChatsFeed("1200px").set(Resources.showLastTextOnlySetting, false).own("Check the links.", 1).reply("They are right.", 1)
      .replyWith([OrderedSteps.said(0, "See [the page](https://example.com/a).", 3)], 3).steer("Skip the large ones.", 4, "m2");
    await feed.openAsync();
    await Wait.until(() => expect(rowOf("m2").querySelectorAll("a, .steered-message .nol-markdown-paragraph")).toHaveLength(2), MarkdownWait.coldImport);
    await rest();
    const own = PartReads.one(rowOf("m2"), "a");
    const inside = PartReads.one(rowOf("m2"), ".steered-message");
    const time = timeOf("m2").textContent.trim();
    const pointed: (readonly string[])[] = [];
    for (const part of [own, PartReads.one(inside, ".nol-markdown-paragraph"), own]) {
      await userEvent.hover(part);
      await feed.view.settleAsync();
      pointed.push(shown());
    }
    await rest();
    const focused = [own, PartReads.one(inside, ".nol-message-footer button"), own].map(t => {
      t.focus();
      return [document.activeElement === t, shown()];
    });

    expect(inside.contains(own)).toBe(false);
    expect(pointed).toEqual([[time], [], [time]]);
    expect(focused).toEqual([[true, [time]], [true, []], [true, [time]]]);
  });

  it("stays away while the chat scrolls under a still pointer, and shows on focus even then", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .own("Check the links.", 1).reply("They are right.", 1).reply("See [the page](https://example.com/a).", 3);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all("[data-message-id=m2] a")).toHaveLength(1), MarkdownWait.coldImport);
    await userEvent.hover(PartReads.one(rowOf("m2"), ".nol-markdown-paragraph"));
    await Wait.until(() => expect(shown()).toHaveLength(1));
    const list = Required.of(rowOf("m2").closest(".nol-virtual-list-viewport"));
    list.classList.add("nol-virtual-list-scrolling");
    const scrolling = shown();
    PartReads.one(rowOf("m2"), "a").focus();
    const focused = shown().length;
    list.classList.remove("nol-virtual-list-scrolling");

    expect([scrolling, focused, shown().length]).toEqual([[], 1, 1]);
  });
});
