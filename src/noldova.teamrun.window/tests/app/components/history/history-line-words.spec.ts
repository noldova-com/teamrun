/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import "@noldova/context.core";
import {
  Approval, ApprovalKind, ApprovalQuestion, ApprovalStatus, BackgroundTask, BackgroundTaskStatus, DetailKind, EventName, MessageDetail, MessageStatus,
  MethodName, QuestionOption
} from "@noldova/teamrun.protocol";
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
import { WordPoint } from "../../../fixtures/word-point.fixture";

describe("HistoryComponent with words that open and close their line", () => {
  const running = [...OrderedSteps.ran(0, "Check the list", 3), ...OrderedSteps.runs(2, "Open the page", 3)];
  let feed: OtherChatsFeed;
  const one = (selector: string): HTMLElement => Required.of(feed.all(selector)[0]);
  const state = (): string | null => one(".work-open").getAttribute("aria-expanded");
  const selectWords = (words: HTMLElement): void => getSelection()?.selectAllChildren(words);
  const press = (element: HTMLElement): void => {
    const { clientX, clientY } = WordPoint.on(element);
    element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1, clientX, clientY }));
  };
  const waitOut = (milliseconds: number = Resources.secondClickMilliseconds): void => {
    const clock = TestBed.inject(ClockService);
    if (clock instanceof FakeClock)
      clock.advance(milliseconds);
  };

  afterEach(() => {
    getSelection()?.removeAllRanges();
    feed.release();
  });

  it.each(["900px", "24rem"])("opens and closes a line by the dot and by the words of what runs now, in %s, and keeps its heading in place", async width => {
    feed = new OtherChatsFeed(width).own("Check the list first.", 1).reply("It's checked.", 1).from("Bob", "Are the links right?", 3)
      .put(3, "m2", running.slice(0, 2), MessageStatus.Running, 3);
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
    expect([getComputedStyle(one(".work-live .work-words > span")).cursor, feed.all(".work-head button.work-open, .work-live button:not(.work-stop)").length])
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
    one(".work-live .work-words > span").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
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

    expect(feed.all(".running-dot.opens, .work-words > .opens")).toEqual([]);
  });

  it("opens and closes a working reply's steps by the dot on its name row", async () => {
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

  it("does nothing for a click on the empty space after a short text being written, and opens the line for one on the text", async () => {
    feed = new OtherChatsFeed("900px").from("Bob", "Are the links right?", 3)
      .put(1, "m0", [...running.slice(0, 2), OrderedSteps.said(2, "They are.", 3)], MessageStatus.Running, 3);
    await feed.openAsync();
    await Wait.until(() => expect(feed.shownTexts(".work-live .work-words")).toEqual(["They are."]), MarkdownWait.coldImport);
    const words = one(".work-live .work-words");
    const { width, height } = words.getBoundingClientRect();
    const blank = width - one(".work-live .work-words > span").getBoundingClientRect().width;
    await userEvent.click(words, { position: { x: width - 4, y: height / 2 } });
    await feed.view.settleAsync();
    const after = state();
    await userEvent.click(words, { position: { x: 4, y: height / 2 } });
    await feed.view.settleAsync();

    expect(blank).toBeGreaterThan(100);
    expect([after, state()]).toEqual(["false", "true"]);
  });

  describe("at the end of a long chat that follows new replies", () => {
    const steps = Array.from({ length: 30 }, (_, index) => [...OrderedSteps.ran(index * 3, `Step ${index}`, 9),
      OrderedSteps.said(index * 3 + 2, `Part ${index} is done.`, 9)]).flat();

    beforeEach(() => {
      feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true);
      for (let minute = 0; minute < 8; minute++)
        feed.own("Go.", minute).reply("A long answer. ".repeat(60), minute);
    });

    it.each([
      ["a line", ".work-dot", ".work-open", true], ["a line", ".work-live .work-words > span", ".work-open", true],
      ["a reply's steps", ".name-work .activity-dot", ".name-work .activity-toggle", false]
    ] as const)("keeps the heading of %s in place as a click on %s opens it", async (_, clicked, heading, isLine) => {
      const details = [...steps, new MessageDetail(90, DetailKind.Reasoning, "I compare the links.", null, OtherChatsFeed.at(9))];
      if (isLine)
        feed.from("Bob", "Are the links right?", 9);
      else
        feed.own("Check the links.", 9);
      await feed.put(17, "m16", details, MessageStatus.Running, 9).openAsync();
      await feed.scrollToEndAsync();
      await Wait.until(() => expect(feed.all(clicked)).toHaveLength(1), MarkdownWait.coldImport);
      const viewport = Required.of(feed.view.viewport());
      const [before, height] = [feed.placeOf(heading), viewport.scrollHeight];
      await userEvent.click(one(clicked));
      await feed.view.settleAsync();

      expect(one(heading).getAttribute("aria-expanded")).toBe("true");
      expect(viewport.scrollHeight - height).toBeGreaterThan(viewport.clientHeight / 2);
      expect(Math.abs(feed.placeOf(heading) - before)).toBeLessThan(1);
    });

    it.each([["arrow", ".nol-teamrun-answer-toggle"], ["Answer button", ".nol-teamrun-answer-buttons button"]])(
      "keeps a waiting teammate's question in place as its %s opens it", async (_, clicked) => {
        const heading = ".nol-teamrun-answer-toggle";
        const options = ["Web", "Desktop", "Phone", "Watch"].map(t => new QuestionOption(t, `It runs on a ${t}.`));
        const questions = ["Which platform?", "Which one comes next?", "Which one comes last?"]
          .map((t, index) => new ApprovalQuestion(`q${index}`, `Part ${index}`, t, options, false, false, false));
        feed.noted("wentAhead", "Bob waits.", 9, { chatId: "c2", messageId: "r9", teammateName: "Bob" });
        await feed.openAsync();
        feed.context.emit(EventName.ApprovalCreated, new Approval("q1", "r9", ApprovalKind.Question, "AskUserQuestion", "Which platform?", null,
          SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null, questions).toJson());
        await Wait.until(() => expect(feed.all(clicked)).toHaveLength(1), MarkdownWait.coldImport);
        waitOut(Resources.answerLineGuardMilliseconds);
        await feed.scrollToEndAsync();
        const viewport = Required.of(feed.view.viewport());
        const [before, height] = [feed.placeOf(heading), viewport.scrollHeight];
        await userEvent.click(one(clicked));
        await feed.view.settleAsync();

        expect(one(heading).getAttribute("aria-expanded")).toBe("true");
        expect(viewport.scrollHeight - height).toBeGreaterThan(100);
        expect(Math.abs(feed.placeOf(heading) - before)).toBeLessThan(1);
      });

    it("closes a long text by its words as its own button does, with its row in the same place", async () => {
      const long = "It took a while to find out why. ".repeat(200);
      const details = [OrderedSteps.said(0, long, 9), ...OrderedSteps.ran(1, "Run it", 9)];
      await feed.from("Bob", "Does it end?", 9).put(17, "m16", details, MessageStatus.Running, 9).openAsync();
      await feed.clickAsync(".work-open");
      await feed.scrollToEndAsync();
      const row = (): HTMLElement => Required.of(feed.all(".work-entry").find(t => t.textContent.includes("It took a while")));
      const places: number[] = [];
      for (const isWords of [false, true]) {
        PartReads.one(row(), "button.work-row").click();
        await Wait.until(() => expect(row().querySelector(".work-message .nol-markdown-paragraph")).not.toBeNull(), MarkdownWait.coldImport);
        await feed.view.settleAsync();
        await feed.scrollToEndAsync();
        press(PartReads.one(row(), isWords ? ".work-message .nol-markdown-paragraph" : "button.work-row"));
        waitOut();
        await feed.view.settleAsync();
        expect(row().querySelector(".work-body")).toBeNull();
        places.push(feed.view.insideOf(row()));
      }

      expect(Math.abs(Required.of(places[1]) - Required.of(places[0]))).toBeLessThan(1);
    });
  });

  it.each(["text", "notice"].flatMap(kind => [["one line", ""], ["several lines", "\n\nNext I run it again."]]
    .map(([size, more]) => [kind, size, more] as const)))(
    "closes an opened %s of %s by its words once no second click comes in the short wait, and not for a double click", async (kind, _, more) => {
      const text = `The check itself now ends. ${"It took a while to find out why. ".repeat(4)}${more}`;
      const said = kind === "text" ? OrderedSteps.said(2, text, 4) : new MessageDetail(2, DetailKind.Note, text, null, OtherChatsFeed.at(4));
      feed = new OtherChatsFeed("24rem").from("Bob", "Does it end?", 3).awaits("m1")
        .put(1, "m0", [...running.slice(0, 2), said, ...OrderedSteps.ran(3, "Run it", 5)], MessageStatus.Completed, 3);
      await feed.openAsync();
      await feed.clickAsync(".work-open");
      const row = (): HTMLElement => kind === "text" ? Required.of(feed.all(".work-entry")[2]) : one(".work-entry.work-notice");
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

  it.each(["text", "notice"])("leaves an opened %s open for a click on the empty space after its last word", async kind => {
    const text = `The check itself now ends. ${"It took a while to find out why. ".repeat(4)}\n\nNext.`;
    const said = kind === "text" ? OrderedSteps.said(2, text, 4) : new MessageDetail(2, DetailKind.Note, text, null, OtherChatsFeed.at(4));
    feed = new OtherChatsFeed().from("Bob", "Does it end?", 3).awaits("m1")
      .put(1, "m0", [...running.slice(0, 2), said, ...OrderedSteps.ran(3, "Run it", 5)], MessageStatus.Completed, 3);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    const row = (): HTMLElement => kind === "text" ? Required.of(feed.all(".work-entry")[2]) : one(".work-entry.work-notice");
    PartReads.one(row(), "button.work-row").click();
    await Wait.until(() => expect(row().querySelectorAll(".work-message .nol-markdown-paragraph")).toHaveLength(2), MarkdownWait.coldImport);
    const last = Required.of([...row().querySelectorAll<HTMLElement>(".work-message .nol-markdown-paragraph")].at(-1));
    const { width, height } = last.getBoundingClientRect();
    const seen: unknown[] = [];
    for (const x of [width - 4, 4]) {
      await userEvent.click(last, { position: { x, y: height / 2 } });
      const cursor = getComputedStyle(last).cursor;
      waitOut();
      await feed.view.settleAsync();
      seen.push([cursor === "pointer", row().querySelector(".work-body") !== null]);
    }

    expect(seen).toEqual([[false, true], [true, false]]);
  });

  it.each(["text", "notice"])("closes an opened %s by its words, but not by its link, its file or its code", async kind => {
    const text = "The session was reset.\n\nSee [the page](https://example.com/a) and [the notes](notes.txt).\n\n```ts\nconst a = 1;\n```";
    const said = kind === "text" ? OrderedSteps.said(2, text, 4) : new MessageDetail(2, DetailKind.Note, text, null, OtherChatsFeed.at(4));
    feed = new OtherChatsFeed().from("Bob", "Does it end?", 3).awaits("m1")
      .put(1, "m0", [...running.slice(0, 2), said, ...OrderedSteps.ran(3, "Run it", 5)], MessageStatus.Completed, 3);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    const row = (): HTMLElement => kind === "text" ? Required.of(feed.all(".work-entry")[2]) : one(".work-entry.work-notice");
    PartReads.one(row(), "button.work-row").click();
    const file = "a.nol-markdown-file-link";
    await Wait.until(() => expect([file, "pre", "nol-code-block button"].map(t => row().querySelectorAll(`.work-message ${t}`).length > 0))
      .toEqual([true, true, true]), MarkdownWait.coldImport);
    const seen: boolean[] = [];
    const opened: number[] = [];
    for (const part of [`a:not(${file.slice(1)})`, file, "pre", "nol-code-block button"]) {
      press(PartReads.one(row(), `.work-message ${part}`));
      waitOut();
      await feed.view.settleAsync();
      seen.push(!Object.isNull(row().querySelector(".work-body")));
      opened.push(feed.context.openedFiles.length);
    }
    press(PartReads.one(row(), ".nol-markdown-paragraph"));
    waitOut();
    await feed.view.settleAsync();

    expect([seen, opened, row().querySelector(".work-body")]).toEqual([[true, true, true, true], [0, 1, 1, 1], null]);
  });
});
