/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ContentClip, DetailKind, MessageDetail, MethodName } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with messages selected that aren't drawn", () => {
  const count = 600;
  const middle = 300;
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed();
  });

  afterEach(() => {
    getSelection()?.removeAllRanges();
    feed.release();
  });

  const addTo = (end: number): void => {
    while (feed.count() < end)
      if (feed.count() % 2 === 0)
        feed.own(`Text **${feed.count()}** asks.`, feed.count());
      else
        feed.reply(`Text **${feed.count()}** answers.`, feed.count());
  };

  const textOf = (row: number): Text => {
    const paragraph = Required.of(feed.view.slotOf(row)?.querySelector(".nol-markdown-paragraph"));
    return Required.of([...paragraph.childNodes].find(t => t instanceof Text));
  };

  const selectAsync = async (first: number, last: number): Promise<number> => {
    await feed.openAsync();
    const viewport = Required.of(feed.view.viewport());
    viewport.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
    viewport.scrollTop = 0;
    await Wait.until(() => expect(textOf(first).data).toBe("Text "), MarkdownWait.coldImport);
    const selection = Required.of(getSelection());
    selection.setBaseAndExtent(textOf(first), 0, textOf(first), 4);
    await feed.view.settleAsync();
    await feed.scrollToEndAsync();
    await Wait.until(() => expect(textOf(last).data).toBe("Text "));
    const asked = feed.context.requests.length;
    selection.setBaseAndExtent(textOf(first), 0, textOf(last), 4);
    await feed.view.settleAsync();
    return asked;
  };

  const copy = (target: Element = Required.of(feed.view.viewport())): ClipboardEvent => {
    const event = new ClipboardEvent("copy", { clipboardData: new DataTransfer(), bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
  };

  const copiedAsync = async (): Promise<readonly [string, string]> => {
    let event = copy();
    await Wait.until(() => {
      event = copy();
      expect(event.clipboardData?.getData("text/plain")).not.toBe("");
    });
    return [Required.of(event.clipboardData).getData("text/plain"), Required.of(event.clipboardData).getData(Resources.copiedMarkdownType)];
  };

  const numbersIn = (text: string, pattern: RegExp): readonly number[] => [...text.matchAll(pattern)].map(t => Number(t[1]));

  const notice = (): string | null => feed.all(".nol-virtual-list-failure")[0]?.textContent.trim() ?? null;

  it("copies every message from near the start of a long chat to its end in order, a folded line as its words, and moves and marks nothing", async () => {
    addTo(middle);
    feed.from("Bob", "Folded words.", middle).from("Ann", "More folded words.", middle + 1);
    addTo(count);
    const asked = await selectAsync(2, count - 1);
    const top = Required.of(feed.view.viewport()).scrollTop;

    const [text, markdown] = await copiedAsync();

    const rows = Array.from({ length: count - 4 }, (_, i) => i + 3).filter(t => t !== middle && t !== middle + 1);
    expect(numbersIn(text, /Text (\d+)/g)).toEqual([2, ...rows]);
    expect(numbersIn(markdown, /Text \*\*(\d+)\*\*/g)).toEqual([2, ...rows]);
    const folded = text.slice(text.indexOf(`Text ${middle - 1} `), text.indexOf(`Text ${middle + 2} `));
    expect(folded).toContain("2 messages");
    expect(folded).toContain("Bob");
    expect(text).not.toContain("olded words");
    expect(Required.of(feed.view.viewport()).scrollTop).toBe(top);
    expect(new Set(feed.context.requests.slice(asked).map(t => t.method))).toEqual(new Set([FakeWindowPartContext.qualify(MethodName.MessagePage)]));
  });

  it("copies nothing and says so while the messages are loading", async () => {
    addTo(count);
    feed.holdEarlier(t => t.before < count - 150 && t.start > 150);
    await selectAsync(2, count - 1);

    const event = copy();
    await feed.view.settleAsync();

    expect([event.defaultPrevented, event.clipboardData?.getData("text/plain"), notice()]).toEqual([true, "", Resources.copyMessagesLoading]);
  });

  it("copies nothing and says so when a message can't be loaded", async () => {
    addTo(count);
    feed.failEarlier(t => t.before < count - 150 && t.start > 150);
    await selectAsync(2, count - 1);

    copy();
    await Wait.until(() => expect(notice()).toBe(Resources.copyMessagesFailed));

    expect(copy().clipboardData?.getData("text/plain")).toBe("");
  });

  it("says too that too many messages are selected in the chat's own words", async () => {
    addTo(4);
    await feed.openAsync();

    expect(feed.view.list().copyMessages().tooMany).toBe(Resources.copyMessagesTooMany);
  });

  it("copies nothing and says so when the window holds a selected message only in part", async () => {
    addTo(middle);
    feed.replyWith([new MessageDetail(0, DetailKind.Text, "Shortened words.", null, OtherChatsFeed.at(middle), null,
      [new ContentClip(ContentClip.pathOf(["text"]), 300_000)])], middle);
    addTo(count);
    await selectAsync(2, count - 1);

    copy();
    await Wait.until(() => expect(notice()).toBe(Resources.copyMessagesFailed));
  });

  it("leaves a triple-clicked line above the messages to the page", async () => {
    addTo(4);
    await feed.openAsync();
    await Wait.until(() => expect(textOf(0).data).toBe("Text "), MarkdownWait.coldImport);
    const line = document.createElement("p");
    line.textContent = "The line above.";
    feed.view.element().before(line);

    Required.of(getSelection()).setBaseAndExtent(Required.of(line.firstChild), 0, Required.of(feed.view.slotOf(0)), 0);
    await feed.view.settleAsync();

    expect(copy(line).defaultPrevented).toBe(false);
    expect(getSelection()?.toString().trim()).toBe("The line above.");
    line.remove();
  });
});
