/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import "@noldova/context.core";
import { BackgroundTask, BackgroundTaskStatus, DetailKind, MessageDetail, MessageStatus, MethodName } from "@noldova/teamrun.protocol";
import { userEvent } from "vitest/browser";

import { ClockService } from "../../../../src/app/services/clock.service";
import { Resources } from "../../../../src/resources";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OrderedSteps } from "../../../fixtures/ordered-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with words that open and close their line", () => {
  const running = [...OrderedSteps.ran(0, "Check the list", 3), ...OrderedSteps.runs(2, "Open the page", 3)];
  let feed: OtherChatsFeed;
  const one = (selector: string): HTMLElement => Required.of(feed.all(selector)[0]);
  const state = (): string | null => one(".work-open").getAttribute("aria-expanded");
  const selectWords = (words: HTMLElement): void => getSelection()?.selectAllChildren(words);
  const waitOut = (): void => {
    const clock = TestBed.inject(ClockService);
    if (clock instanceof FakeClock)
      clock.advance(Resources.secondClickMilliseconds);
  };

  afterEach(() => {
    getSelection()?.removeAllRanges();
    feed.release();
  });

  it.each(["900px", "24rem"])("opens and closes a line by the dot and by the words of what runs now, in %s, and keeps its heading in place", async width => {
    feed = new OtherChatsFeed(width).own("Check the list first.", 1).reply("It's checked.", 1).from("Bob", "Are the links right?", 3)
      .put(3, "m2", [...running.slice(0, 2), OrderedSteps.said(2, "The list is right, and the page is next.", 3)], MessageStatus.Running, 3);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".work-dot")).toHaveLength(1), MarkdownWait.coldImport);
    const top = one(".work-open").getBoundingClientRect().top;
    const seen: unknown[] = [];
    for (const part of [".work-dot", ".work-dot", ".work-live .work-words", ".work-live .work-words"]) {
      await userEvent.click(one(part));
      await feed.view.settleAsync();
      seen.push([state(), Math.abs(one(".work-open").getBoundingClientRect().top - top) < 1]);
    }

    expect(seen).toEqual([["true", true], ["false", true], ["true", true], ["false", true]]);
    expect([getComputedStyle(one(".work-live .work-words")).cursor, feed.all(".work-head button.work-open, .work-live button:not(.work-stop)").length])
      .toEqual(["pointer", 1]);
  });

  it("leaves a line as it is while its words are selected, and beside the words, its task, its waiting messages and its Stop", async () => {
    feed = new OtherChatsFeed().from("Bob", "Are the links right?", 3).put(1, "m0", running, MessageStatus.Running, 3)
      .from("Ann", "And the pictures?", 4).awaits("m1");
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([new BackgroundTask("b1", "c1", "m1", "claude", "npm run build",
      BackgroundTaskStatus.Running, null, OtherChatsFeed.at(4), null, "")]));
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".work-live .nol-chip")).toHaveLength(1), MarkdownWait.coldImport);
    selectWords(one(".work-live .work-words"));
    one(".work-live .work-words").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    const selected = state();
    getSelection()?.removeAllRanges();
    one("nol-teamrun-line-work").click();
    const beside = state();
    one(".work-live .running-work").click();
    await feed.view.settleAsync();
    const task = state();
    one(".work-stop").click();
    await feed.view.settleAsync();

    expect([selected, beside, task, state()]).toEqual(["false", "false", "false", "false"]);
  });

  it("leaves the words of a line with nothing to open plain", async () => {
    feed = new OtherChatsFeed().own("Check it.", 1).replyWith([], 1, MessageStatus.Running);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".running-dot").length).toBeGreaterThan(0), MarkdownWait.coldImport);

    expect(feed.all(".running-dot.opens, .work-words.opens, .step-live-words.opens")).toEqual([]);
  });

  it("opens and closes a working reply's steps by the dot on its name row and by the step it thinks about, which has nothing of its own", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true).own("Check the links.", 1)
      .put(1, "m0", running.slice(0, 2), MessageStatus.Running, 1);
    await feed.openAsync();
    const expanded = (): string | null => one(".name-work .activity-toggle").getAttribute("aria-expanded");
    await Wait.until(() => expect(expanded()).toBe("false"), MarkdownWait.coldImport);
    await userEvent.click(one(".name-work .activity-dot"));
    const opened = expanded();
    await userEvent.click(one(".name-work .activity-dot"));

    expect([opened, expanded(), feed.all(".name-work button.activity-toggle").length]).toEqual(["true", "false", 1]);
  });

  it.each([["text", "The check itself now ends."], ["text", "The check now ends.\n\nNext I run it again."]])(
    "closes an opened %s row by its words once no second click comes: %s", async (_, text) => {
      feed = new OtherChatsFeed("24rem").from("Bob", "Does it end?", 3).awaits("m1")
        .put(1, "m0", [...running.slice(0, 2), OrderedSteps.said(2, `${text} ${"It took a while to find out why. ".repeat(4)}`, 4),
        ...OrderedSteps.ran(3, "Run it", 5)], MessageStatus.Completed, 3);
      await feed.openAsync();
      await feed.clickAsync(".work-open");
      const row = (): HTMLElement => Required.of(feed.all(".work-entry")[2]);
      await Wait.until(() => expect(row().querySelector("button.work-row")).not.toBeNull(), MarkdownWait.coldImport);
      PartReads.one(row(), "button.work-row").click();
      await Wait.until(() => expect(row().querySelector(".work-message .nol-markdown-paragraph")).not.toBeNull(), MarkdownWait.coldImport);
      const isOpen = (): boolean => !Object.isNull(row().querySelector(".work-body"));
      const words = PartReads.one(row(), ".work-message .nol-markdown-paragraph");
      await userEvent.dblClick(words);
      waitOut();
      await feed.view.settleAsync();
      const selected = [isOpen(), getSelection()?.isCollapsed];
      getSelection()?.removeAllRanges();
      await userEvent.click(words);
      const before = isOpen();
      waitOut();
      await feed.view.settleAsync();

      expect([selected, before, isOpen()]).toEqual([[true, false], true, false]);
    });

  it("closes an opened note by its words, but not by its link, its file or its code", async () => {
    const text = "The session was reset.\n\nSee [the page](https://example.com/a) and `notes.txt`.\n\n```ts\nconst a = 1;\n```";
    feed = new OtherChatsFeed().from("Bob", "Does it end?", 3)
      .put(1, "m0", [...running.slice(0, 2), new MessageDetail(2, DetailKind.Note, text, null, OtherChatsFeed.at(4)),
      ...OrderedSteps.ran(3, "Run it", 5)], MessageStatus.Completed, 3);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    const note = (): HTMLElement => one(".work-entry.work-notice");
    PartReads.one(note(), "button.work-row").click();
    await Wait.until(() => expect(note().querySelectorAll("a, pre, button").length).toBeGreaterThan(2), MarkdownWait.coldImport);
    const seen: boolean[] = [];
    for (const part of ["a", "pre", "nol-code-block button"]) {
      PartReads.one(note(), `.work-message ${part}`).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
      waitOut();
      await feed.view.settleAsync();
      seen.push(!Object.isNull(note().querySelector(".work-body")));
    }
    PartReads.one(note(), ".nol-markdown-paragraph").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    waitOut();
    await feed.view.settleAsync();

    expect([seen, note().querySelector(".work-body")]).toEqual([[true, true, true], null]);
  });
});
