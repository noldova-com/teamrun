/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { zzRegister } from "../../../fixtures/zz-each.fixture";
import "@noldova/context.core";
import { ChatSearchHit, DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";
import type {} from "@vitest/browser-playwright";
import { cdp } from "vitest/browser";

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OrderedSteps } from "../../../fixtures/ordered-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { MessageFocus } from "../../../../src/app/models/message-focus";

zzRegister();

describe("HistoryComponent as a second step joins the row of an opened one", () => {
  const command = [
    new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "tests", title: "Run the tests" }, OtherChatsFeed.at(3)),
    new MessageDetail(1, DetailKind.Note, "All 12 pass.", { toolUseId: "tests", isError: false }, OtherChatsFeed.at(3))
  ];
  const thought = [new MessageDetail(0, DetailKind.Reasoning, "The merge waits.\n\nAll 12 pass.", null, OtherChatsFeed.at(3))];
  const long = `${"The suite ran every case in order. ".repeat(30)}All 12 pass.`;
  const longCommand = [Required.of(command[0]), new MessageDetail(1, DetailKind.Note, long, { toolUseId: "tests", isError: false }, OtherChatsFeed.at(3))];
  const longThought = [new MessageDetail(0, DetailKind.Reasoning, long, null, OtherChatsFeed.at(3))];
  const later = (details: readonly MessageDetail[]): readonly MessageDetail[] => [...OrderedSteps.ran(0, "Read the list", 3), OrderedSteps.said(2, "The list is right.", 3),
    ...details.map(t => new MessageDetail(t.sequence + 3, t.kind, t.text, t.payload, t.createdAt))];
  const second = OrderedSteps.ran(6, "Merge it", 4);
  const said = OrderedSteps.said(8, "It's merged.", 5);
  let feed: OtherChatsFeed;
  let line: number;

  const textOf = (words: string): Node => {
    const texts = document.createTreeWalker(feed.view.element(), NodeFilter.SHOW_TEXT);
    let text = texts.nextNode();
    while (text?.textContent?.includes(words) === false)
      text = texts.nextNode();
    return Required.of(text);
  };
  const textTop = (words: string): number => {
    const text = textOf(words);
    const range = document.createRange();
    const from = text.textContent?.indexOf(words) ?? 0;
    range.setStart(text, from);
    range.setEnd(text, from + words.length);
    return range.getBoundingClientRect().top;
  };
  const readBox = (): DOMRect => Required.of(textOf("All 12 pass.").parentElement?.closest(":is(.work-message, .call-body)")).getBoundingClientRect();
  const sidesMoved = (before: DOMRect, after: DOMRect): number => Math.max(Math.abs(after.left - before.left), Math.abs(after.right - before.right));
  const viewTop = (): number => Required.of(feed.view.viewport()).getBoundingClientRect().top;
  const joinAsync = (first: readonly MessageDetail[], ...others: readonly MessageDetail[]): Promise<void> =>
    feed.putAsync(line + 1, `m${String(line)}`, [...first, ...others], MessageStatus.Running, 3);
  const scrollTo = (viewport: HTMLElement, top: number): void => {
    viewport.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
    viewport.scrollTop = top;
    viewport.dispatchEvent(new Event("scroll"));
  };
  const scrollBy = (viewport: HTMLElement, distance: number): void => {
    viewport.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
    viewport.scrollTop += distance;
  };
  const inGapAsync = async (act: () => void): Promise<void> => {
    const gap = new MutationObserver(() => {
      gap.disconnect();
      act();
    });
    gap.observe(Required.of(feed.all(".work-body").at(-1)), { childList: true, subtree: true });
    await joinAsync(command, ...second);
  };
  const joinAfterScrollAsync = async (first: readonly MessageDetail[], place: number, frames: number): Promise<void> => {
    const viewport = Required.of(feed.view.viewport());
    const scrolled = new Promise<void>(resolve => {
      viewport.addEventListener("scroll", () => resolve(), { once: true });
    });
    const joinInAsync = (left: number): Promise<void> => left === 0 ? joinAsync(first, ...second)
      : new Promise((resolve, reject) => {
        requestAnimationFrame(() => void joinInAsync(left - 1).then(resolve, reject));
      });
    scrollBy(viewport, textTop("All 12 pass.") - viewTop() - place);
    await Wait.settled(scrolled, "The scroll");
    await joinInAsync(frames);
  };
  const openAsync = async (first: readonly MessageDetail[], before: number, after: number, isFollowed: boolean = false): Promise<void> => {
    for (let index = 0; index < before; index++)
      feed.own(`Question ${String(index)}.`, 1).reply(`Answer ${String(index)}.`, 1);
    line = 2 * before;
    feed.from("Bob", "Is it merged?", 3).put(line + 1, `m${String(line)}`, first, MessageStatus.Running, 3);
    if (isFollowed)
      feed.from("Cy", "The patch is ready.", 5);
    for (let index = 0; index < after; index++)
      feed.own(`Later question ${String(index)}.`, 6).reply(`Later answer ${String(index)}.`, 6);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    const rows = feed.all("button.work-row");
    Required.of(rows.at(-1)).click();
    await feed.view.settleAsync();
    await Wait.until(() => expect(feed.shownTexts(":is(.work-message, .call-body)").join()).toContain("All 12 pass."), MarkdownWait.coldImport);
  };

  beforeEach(() => {
    feed = new OtherChatsFeed();
  });

  afterEach(() => {
    document.documentElement.style.removeProperty("font-size");
    feed.release();
  });

  describe.each([
    { name: "a command's output", first: command },
    { name: "a thought", first: thought },
    { name: "a command's output in a later row", first: later(command) },
    { name: "a thought in a later row", first: later(thought) }
  ])("with $name open", ({ first }) => {
    it.each([200, 20, -10])("keeps its words in place, %s px below the top of the chat, also when a text then closes the row", async place => {
      await openAsync(first, 8, 8);
      await feed.scrollByAsync(textTop("All 12 pass.") - viewTop() - place);
      const before = textTop("All 12 pass.");
      await joinAsync(first, ...second);
      const joined = textTop("All 12 pass.");
      await joinAsync(first, ...second, said);

      expect(Math.abs(before - viewTop() - place)).toBeLessThan(1);
      expect(Math.max(...[joined, textTop("All 12 pass.")].map(t => Math.abs(t - before)))).toBeLessThan(1);
      expect(feed.shownTexts(".call-title")).toContain("Merge it");
    });

    it("moves them by no more than a short chat can't scroll", async () => {
      await openAsync(first, 0, 0);
      const viewport = Required.of(feed.view.viewport());
      const push = async (height: number): Promise<number> => {
        await joinAsync(first);
        feed.view.element().style.height = `${String(height)}px`;
        await feed.view.settleAsync();
        const before = textTop("All 12 pass.");
        await joinAsync(first, ...second);
        return textTop("All 12 pass.") - before;
      };
      const whole = await push(600);
      const unscrolled = viewport.scrollHeight - viewport.clientHeight;
      await push(100);
      const height = viewport.scrollHeight;
      const part = await push(height - 10);

      expect([unscrolled, viewport.scrollHeight - viewport.clientHeight]).toEqual([0, 10]);
      expect(whole).toBeGreaterThan(20);
      expect(Math.abs(whole - part - 10)).toBeLessThan(1);
    });
  });

  describe.each([
    { name: "a command's long output", first: longCommand },
    { name: "a long thought", first: longThought },
    { name: "a command's long output in a later row", first: later(longCommand) },
    { name: "a long thought in a later row", first: later(longThought) }
  ])("with $name open in a narrow chat", ({ first }) => {
    beforeEach(() => {
      feed.view.element().style.width = "426px";
    });

    it.each([400, 20, -10])("keeps the words after many wraps in place, %s px below the top of the chat", async place => {
      await openAsync(first, 8, 8);
      feed.all(".nol-tool-call-output").forEach(t => {
        t.scrollTop = t.scrollHeight;
      });
      await feed.scrollByAsync(textTop("All 12 pass.") - viewTop() - place);
      const before = textTop("All 12 pass.");
      const start = readBox();
      await joinAsync(first, ...second);

      expect(Math.abs(before - viewTop() - place)).toBeLessThan(1);
      expect(before - start.top).toBeGreaterThan(200);
      expect(sidesMoved(start, readBox())).toBeLessThan(1);
      expect(Math.abs(textTop("All 12 pass.") - before)).toBeLessThan(1);
    });
  });

  it.each([
    { name: "a command's output", first: longCommand },
    { name: "a thought", first: longThought }
  ])("keeps both sides of $name in place with larger text", async ({ first }) => {
    document.documentElement.style.fontSize = "24px";
    await openAsync(first, 0, 0);
    const start = readBox();
    await joinAsync(first, ...second);

    expect(sidesMoved(start, readBox())).toBeLessThan(1);
  });

  it.each([
    { name: "a command's output", first: command },
    { name: "a thought", first: thought }
  ].flatMap(t => [500, 300, -300, -500].map(distance => ({ ...t, distance }))))("keeps $name where a scroll by $distance px brought it as a step joins", async ({ first, distance }) => {
    await openAsync(first, 16, 8);
    for (let round = 0; round < 2; round++)
      await feed.scrollByAsync(textTop("All 12 pass.") - viewTop() - 300 - distance);
    await joinAfterScrollAsync(first, 300, 0);

    expect(Math.abs(textTop("All 12 pass.") - viewTop() - 300)).toBeLessThan(1);
  });

  describe("on a slowed page", () => {
    afterEach(async () => {
      await cdp().send("Emulation.setCPUThrottlingRate", { rate: 1 });
    });

    it.each([
      { name: "a command's output", first: command },
      { name: "a thought", first: thought }
    ].flatMap(t => [1, 2].map(frames => ({ ...t, frames }))))("keeps $name in place as a step joins in animation frame $frames after a scroll", async ({ first, frames }) => {
      await openAsync(first, 8, 8);
      await cdp().send("Emulation.setCPUThrottlingRate", { rate: 8 });
      await joinAfterScrollAsync(first, 200, frames);

      expect(Math.abs(textTop("All 12 pass.") - viewTop() - 200)).toBeLessThan(1);
    });
  });

  it("keeps the words of a step opened in the render that closed one of the same height as another step joins it", async () => {
    await openAsync(later(command), 8, 8);
    const rowOf = (title: string): HTMLElement => Required.of(feed.all("button.work-row").find(t => t.textContent.includes(title)));
    const heightOf = (): number => Required.of(feed.all(".work-entries").at(-1)).getBoundingClientRect().height;
    rowOf("Run the tests").click();
    await feed.view.settleAsync();
    rowOf("Read the list").click();
    await feed.view.settleAsync();
    await feed.scrollByAsync(rowOf("Run the tests").getBoundingClientRect().top - viewTop() - 200);
    const height = heightOf();
    rowOf("Read the list").click();
    rowOf("Run the tests").click();
    await feed.view.settleAsync();
    const swapped = heightOf();
    const before = textTop("All 12 pass.");
    await joinAsync(later(command), ...second);

    expect(feed.shownTexts(".call-title")).toContain("Merge it");
    expect(swapped).toBe(height);
    expect(Math.abs(textTop("All 12 pass.") - before)).toBeLessThan(1);
  });

  it("lets go of an opened step's elements once its line closes", async () => {
    await openAsync(longCommand, 8, 8);
    const body = new WeakRef(Required.of(feed.all(".work-body").at(-1)));
    await feed.clickAsync(".work-open");

    expect(feed.all(".work-body")).toHaveLength(0);
    await expect.poll(async () => {
      await cdp().send("HeapProfiler.collectGarbage");
      return Object.isUndefined(body.deref());
    }, { message: "whether the closed step's elements are gone from memory", timeout: 5_000 }).toBe(true);
  });

  it("leaves a scroll the reader makes just after a step joins where it went", async () => {
    await openAsync(command, 8, 8);
    await feed.scrollByAsync(textTop("All 12 pass.") - viewTop() - 200);
    const viewport = Required.of(feed.view.viewport());
    const before = viewport.scrollTop;
    await inGapAsync(() => scrollTo(viewport, viewport.scrollTop + 60));

    expect(Math.abs(viewport.scrollTop - before - 60)).toBeLessThan(1);
  });

  it("stays at the newest end the reader goes to just after a step joins", async () => {
    await openAsync(command, 8, 8);
    await feed.scrollByAsync(textTop("All 12 pass.") - viewTop() - 200);
    const viewport = Required.of(feed.view.viewport());
    await inGapAsync(() => scrollTo(viewport, viewport.scrollHeight));

    expect(viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop).toBeLessThan(1);
  });

  it.each([
    { name: "another entry of the open line", id: "m16", words: "Is it merged?" },
    { name: "an earlier message", id: "m4", words: "Question 2." }
  ])("shows a search hit in $name that comes as a step joins", async ({ id, words }) => {
    await openAsync(command, 8, 8);
    await feed.scrollByAsync(textTop("All 12 pass.") - viewTop() + 10);
    const sequence = Number(id.slice(1));
    const showing = feed.view.store().showMessage(new ChatSearchHit("c1", "p1", "Chat", id, words, feed.messageAt(sequence).createdAt, sequence), words);
    await Promise.all([showing, joinAsync(command, ...second)]);
    await feed.view.settleAsync();

    const view = Required.of(feed.view.viewport()).getBoundingClientRect();
    expect(textTop(words)).toBeGreaterThanOrEqual(view.top);
    expect(textTop(words)).toBeLessThan(view.bottom);
  });

  it.each([
    { name: "in the render of a jump to an earlier message", isDrawn: false },
    { name: "just after a jump to an earlier message is drawn", isDrawn: true }
  ])("shows the message as a step joins $name", async ({ isDrawn }) => {
    await openAsync(command, 8, 8);
    await feed.scrollByAsync(textTop("All 12 pass.") - viewTop() + 10);
    feed.view.store().focusMessage(new MessageFocus("c1", "m4", 4));
    if (isDrawn)
      feed.view.fixture().detectChanges();
    const joined = joinAsync(command, ...second);
    feed.view.fixture().detectChanges();
    await joined;

    expect(Math.abs(textTop("Question 2.") - viewTop())).toBeLessThan(80);
  });

  it("shows a place another part of the chat reveals just after a step joins", async () => {
    await openAsync(command, 8, 8);
    await feed.scrollByAsync(textTop("All 12 pass.") - viewTop() - 20);
    const rows = feed.view.history();
    await inGapAsync(() => rows.placeAt(4, 40));

    expect(Math.abs(textTop("Question 2.") - viewTop())).toBeLessThan(80);
  });

  it("moves nothing for a line that goes away just after its step joins", async () => {
    await openAsync(command, 8, 8);
    await feed.scrollByAsync(textTop("All 12 pass.") - viewTop() - 200);
    const viewport = Required.of(feed.view.viewport());
    const before = viewport.scrollTop;
    const body = Required.of(feed.all(".work-body").at(-1));
    await inGapAsync(() => body.remove());

    expect(Math.abs(viewport.scrollTop - before)).toBeLessThan(1);
  });

  it("follows the newest end of the chat as a step joins there", async () => {
    await openAsync(command, 12, 0);
    await feed.scrollToEndAsync();
    await joinAsync(command, ...second);
    const viewport = Required.of(feed.view.viewport());

    expect(viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop).toBeLessThan(1);
  });

  it.each([2, 40])("keeps the words below in place when the open step is %s px above the view", async distance => {
    await openAsync(command, 8, 8);
    await feed.scrollByAsync(Required.of(feed.all(".work-body").at(-1)).getBoundingClientRect().bottom - viewTop() + distance);
    const before = textTop("Later question 0.");
    await joinAsync(command, ...second);

    expect(Math.abs(textTop("Later question 0.") - before)).toBeLessThan(1);
  });

  it("keeps the words of a later row of the same line in place when the open step is above the view", async () => {
    await openAsync(command, 8, 8, true);
    await feed.scrollByAsync(Required.of(feed.all(".work-body").at(-1)).getBoundingClientRect().bottom - viewTop() + 2);
    const before = textTop("The patch is ready.");
    await joinAsync(command, ...second);

    expect(before).toBeGreaterThan(viewTop());
    expect(Math.abs(textTop("The patch is ready.") - before)).toBeLessThan(1);
  });

  it("keeps the words above in place when the open step is below the view", async () => {
    await openAsync(command, 8, 8);
    await feed.scrollByAsync(textTop("All 12 pass.") - viewTop() - 300);
    await feed.scrollByAsync(textTop("Answer 7.") - viewTop() - 40);
    feed.view.element().style.height = "80px";
    await feed.view.settleAsync();
    const before = textTop("Answer 7.");
    await joinAsync(command, ...second);

    expect(Math.abs(textTop("Answer 7.") - before)).toBeLessThan(1);
  });
});
