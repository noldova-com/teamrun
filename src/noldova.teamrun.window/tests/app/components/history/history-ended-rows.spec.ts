/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageSender, MessageStatus } from "@noldova/teamrun.protocol";
import { AppearanceFixture, PointerFixture } from "@noldova/ui.components.angular/testing";

import { EndedRowCase } from "../../../fixtures/ended-row-case.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with the rows a restart leaves at a chat's end", () => {
  const place = "Coordination of the release notes and every page they name";
  const note = "This chat wasn't woken: the provider that asked for it is turned off or signed out.";
  const looks = ["640px", "300px"].flatMap(width => [13, 18].flatMap(size => [true, false].map(t => new EndedRowCase(width, size, t))));
  let feed: OtherChatsFeed;
  const box = (selector: string, index: number = 0): DOMRect => Required.of(feed.all(selector)[index]).getBoundingClientRect();
  const middle = (t: DOMRect): number => (t.top + t.bottom) / 2;
  const failed = (minute: number, text: string | null): OtherChatsFeed => feed.woken(["Ada"], minute, [note], { wakeReplies: [{ name: "Ada", status: MessageStatus.Failed, text }] });
  const stopped = (minute: number, ...names: readonly string[]): OtherChatsFeed => feed.woken([], minute, [],
    { wakeTasks: names.map(t => ({ kind: "command", name: t, ending: null, text: "Waiting for the next result." })) });
  const openAsync = async (): Promise<void> => {
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".work-open")).toHaveLength(1), MarkdownWait.coldImport);
    await feed.clickAsync(".work-open");
  };

  afterEach(() => {
    SizedChat.paint(TextSizeCase.default);
    feed.release();
  });

  it.each(looks)("keeps a failed reply's name, time and arrow on one line, with the name cut before them, and its note whole under it, in a chat $width wide with text of $size, with a text of its own $isAnswered", async ({ width, size, isAnswered }) => {
    feed = new OtherChatsFeed(width, place).own("Check the release.", 0).reply("The checks run.", 1);
    failed(17, isAnswered ? "Two checks failed." : null);
    stopped(18, "Watch the build", "Check the links");
    SizedChat.paint(TextSizeCase.default.withMessage(size));
    await openAsync();
    const line = box(isAnswered ? ".reply-line" : ".wake-line");
    const scale = size / 13;
    const isDepartmentShown = width === "640px" || size === 13;
    const parts = (isAnswered ? [".sent-toggle", ".sent-chat", ".reply-when", ".reply-line > .sent-chevron"] : [".wake-toggle", ".wake-chat", ".wake-when", ".wake-chevron"]).map(t => box(t)).filter(t => t.width > 0);
    const [name, time, arrow] = parts.slice(-3).map(t => Required.of(t));
    const sender = Required.of(feed.all(".sent-toggle > .fold-text, .wake-toggle > .fold-text")[0]);
    const under = box(".reply-note, .wake-note");
    const text = document.createRange();
    text.selectNodeContents(Required.of(feed.all(".reply-note, .wake-note")[0]));
    const cover = box(".work-head").top - AppearanceFixture.measureLook("space-1") * scale;

    expect(parts).toHaveLength(isDepartmentShown ? 4 : 3);
    expect(sender.scrollWidth).toBeLessThanOrEqual(sender.clientWidth);
    for (const part of parts)
      AppearanceFixture.expectPixels(middle(part), middle(line));
    expect(Required.of(name).right).toBeLessThanOrEqual(Required.of(time).left);
    expect(Required.of(time).right).toBeLessThanOrEqual(Required.of(arrow).left + 1);
    expect(Required.of(arrow).right).toBeLessThanOrEqual(line.right + 1);
    AppearanceFixture.expectPixels(line.height, AppearanceFixture.measureLook("row-height") * scale);
    AppearanceFixture.expectPixels(under.top - line.bottom, AppearanceFixture.measureLook("row-gap") * scale);
    AppearanceFixture.expectPixels(text.getBoundingClientRect().left, line.left);
    expect(text.getBoundingClientRect().bottom).toBeLessThanOrEqual(cover + 0.5);
  });

  it("keeps the lines from other chats one row high at every width of the chat and zoom of the window", async () => {
    feed = new OtherChatsFeed("992px", place).own("Check the release.", 0).reply("The checks run.", 1);
    failed(17, "Two checks failed.");
    failed(18, null);
    for (const [index, text] of ["Two checks failed.", null].entries())
      feed.woken(["Ada"], 19 + index, [note], { wakeChatId: "deleted", wakeReplies: [{ name: "Ada", status: MessageStatus.Failed, text }] });
    feed.woken(["The teammate who writes the release notes"], 21, [note], { wakeReplies: [] });
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".reply-line, .wake-line")).toHaveLength(5), MarkdownWait.coldImport);
    expect(feed.all(".wake-label")).toHaveLength(1);
    const { style } = feed.view.element();
    const lines = feed.all(".reply-line, .wake-line");
    const row = AppearanceFixture.measureLook("row-height");
    const higher: string[] = [];
    for (const zoom of [0.8, 1, 1.1, 1.25]) {
      style.zoom = String(zoom);
      for (let width = 240; width <= 992; width += 16) {
        style.width = `${String(width)}px`;
        higher.push(...lines.filter(t => t.getBoundingClientRect().height > row * zoom + 0.5).map(t => `${t.className} at ${String(width)}px, zoom ${String(zoom)}`));
      }
    }

    expect(higher).toEqual([]);
  });

  it("shows a cut name or department in full in a tooltip, and none for a name that fits", async () => {
    const name = "The teammate who writes the release notes and every page they name";
    const tip = (): string | null => document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim() ?? null;
    feed = new OtherChatsFeed("300px", place).own("Check the release.", 0).reply("The checks run.", 1);
    for (const [index, text] of ["Two checks failed.", null].entries())
      for (const [step, wakeChatId] of ["c2", "deleted"].entries())
        feed.woken([name], 10 + index * 2 + step, [note], { wakeChatId, wakeReplies: [{ name, status: MessageStatus.Failed, text }] });
    feed.woken([name], 14, [note], { wakeReplies: [] });
    failed(15, "Two checks failed.");
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".reply-line, .wake-line")).toHaveLength(6), MarkdownWait.coldImport);
    const words = feed.all(".sent-toggle, .sent-chat, .sent-chat-gone, .wake-toggle, .wake-chat, .wake-chat-gone, .wake-label");
    const fitting = Required.of(words.at(-2));

    expect(words.map(t => t.className)).toEqual(["sent-toggle", "sent-chat", "sent-toggle", "sent-chat-gone", "wake-toggle", "wake-chat", "wake-toggle",
      "wake-chat-gone", "wake-label", "wake-chat", "sent-toggle", "sent-chat"]);
    for (const cut of words.filter(t => t !== fitting)) {
      await PointerFixture.hoverAsync(cut);
      await Wait.until(() => expect(tip()).toBe(cut.textContent.trim()));
    }
    await PointerFixture.hoverAsync(fitting);
    await Wait.until(() => expect(tip()).toBeNull());
  });

  it.each([true, false])("stands a failed reply a row's gap under tasks that ended before it, folded and opened, with a text of its own %s", async isAnswered => {
    feed = new OtherChatsFeed().own("Check the release.", 0).reply("The checks run.", 1);
    stopped(17, "Watch the build", "Check the links");
    failed(18, isAnswered ? "Two checks failed." : null);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".work-open")).toHaveLength(1), MarkdownWait.coldImport);
    const line = isAnswered ? ".reply-line" : ".wake-line";
    const step = AppearanceFixture.measureLook("row-height") + AppearanceFixture.measureLook("row-gap");
    const folded = middle(box(line)) - middle(box(".work-head"));
    await feed.clickAsync(".work-open");

    AppearanceFixture.expectPixels(folded, step);
    AppearanceFixture.expectPixels(middle(box(line)) - middle(box(".work-row", 1)), step);
  });

  it.each([true, false])("stands a failed reply a message's gap under an answer sent back to another chat, with a text of its own %s", async isAnswered => {
    feed = new OtherChatsFeed().own("Check the release.", 0)
      .replyWith([new MessageDetail(0, DetailKind.Text, "The checks run.", { replyTo: new MessageSender("c2", null, "Alice").toJson() }, SampleData.timestamp)], 1);
    failed(18, isAnswered ? "Two checks failed." : null);
    await feed.openAsync();
    const line = isAnswered ? ".reply-line" : ".wake-line";
    await Wait.until(() => expect(feed.all(`${line}, nol-teamrun-history-message .sent-line`)).toHaveLength(2), MarkdownWait.coldImport);

    AppearanceFixture.expectPixels(box(line).top - Required.of(feed.all("nol-teamrun-history-message").at(-1)).getBoundingClientRect().bottom,
      AppearanceFixture.measureLook("space-1") + AppearanceFixture.measureLook("message-sender-gap"));
  });

  it("aligns the opened tasks a row's gap apart and shows their shared minute on the first row", async () => {
    feed = new OtherChatsFeed().own("Check the release.", 0).reply("The checks run.", 1);
    stopped(18, "Watch the build", "Check the links", "Run the tests");
    await openAsync();
    const rows = feed.all(".work-row").map(t => t.getBoundingClientRect());
    const step = AppearanceFixture.measureLook("row-height") + AppearanceFixture.measureLook("row-gap");

    expect(feed.lines()).toEqual(["3 tasks finished · 12:18 PM", "12:18 PM | Watch the build · Stopped",
      ...["Check the links", "Run the tests"].map(t => `no time | ${t} · Stopped`)]);
    rows.slice(1).forEach((t, index) => AppearanceFixture.expectPixels(t.top - Required.of(rows[index]).top, step));
    AppearanceFixture.expectPixels(middle(Required.of(rows[0])) - middle(box(".work-head")), step);
    const stamp = box(".work-stamp");
    AppearanceFixture.expectPixels(stamp.left - box(".work-head").left, AppearanceFixture.measureLook("space-3"));
    const labels = feed.all(".work-said").map(t => t.getBoundingClientRect().left);
    expect(labels).toHaveLength(3);
    const first = Required.of(labels[0]);
    expect(first).toBeGreaterThan(stamp.right);
    labels.slice(1).forEach(left => AppearanceFixture.expectPixels(left, first));
  });

  it("says each row's time once the tasks of a line ended at different times", async () => {
    feed = new OtherChatsFeed().own("Check the release.", 0).reply("The checks run.", 1);
    stopped(18, "Watch the build");
    stopped(20, "Check the links");
    await openAsync();

    expect(feed.lines()).toEqual(["2 tasks finished · 12:18–12:20 PM", "12:18 PM | Watch the build · Stopped", "12:20 PM | Check the links · Stopped"]);
  });
});
