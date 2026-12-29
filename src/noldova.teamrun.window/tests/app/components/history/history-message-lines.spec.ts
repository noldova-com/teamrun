/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { LineActions } from "../../../fixtures/line-actions.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PointedRow } from "../../../fixtures/pointed-row.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent's replies, as their lines of work show", () => {
  let feed: OtherChatsFeed;

  afterEach(() => feed.release());

  it("moves, hides and covers nothing in a message or its reply under the pointer", async () => {
    PointedRow.applyLook();
    feed = new OtherChatsFeed().own("Where do we sail?", 1).reply("North, past the lighthouse.", 2);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all("nol-teamrun-history-message nol-markdown-view p").length).toBeGreaterThan(0), MarkdownWait.coldImport);
    const messages = feed.all("nol-teamrun-history-message");

    expect(messages).toHaveLength(2);
    for (const message of messages)
      expect(await PointedRow.changesAsync(message)).toEqual([]);
  });

  it("opens the line with the message an empty reply that ran no steps answers, with no row for the reply, with only the last text shown", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, true).from("Bob", "Ready.", 2).reply(".", 3);
    await feed.openAsync();
    await feed.clickAsync(".work-open");

    await Wait.until(() => expect(feed.lines()).toEqual(["1 message from Bob · 12:02–12:03 PM", "12:02 PM | From Bob · Ready."]),
      MarkdownWait.coldImport);
    expect([feed.rows(), feed.messageIds()]).toEqual([["1 message from Bob | 12:02–12:03 PM"], []]);
  });

  it("opens a message with a note together with the empty reply to it, with no line of work without steps, and closes both, with only the last text shown", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, true)
      .fromWithNote("Bob", "Ready.", "Bob's message was cut.", 2).reply(".", 3);
    await feed.openAsync();
    const shown = (): readonly number[] => [feed.all("nol-teamrun-reply-line .sent-text").length, feed.messageIds().length];
    const closed = shown();
    await feed.clickAsync("nol-teamrun-reply-line .sent-toggle");

    await Wait.until(() => expect(feed.messageIds()).toEqual(["m1"]));
    expect([closed, shown(), feed.all("nol-teamrun-history-message .activity-line").length]).toEqual([[0, 0], [1, 1], 0]);
    await feed.clickAsync("nol-teamrun-reply-line .sent-chevron");
    expect(shown()).toEqual([0, 0]);
  });

  it("shows the empty reply to a message with a note from the start with messages from other chats Open, until its line is closed", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.otherChatMessagesSetting, Resources.otherChatMessagesOpen)
      .fromWithNote("Bob", "Ready.", "Bob's message was cut.", 2).reply(".", 3);
    await feed.openAsync();
    const shown = (): readonly number[] => [feed.all("nol-teamrun-reply-line .sent-text").length, feed.messageIds().length];
    const opened = shown();
    await feed.clickAsync("nol-teamrun-reply-line .sent-toggle");
    const closed = shown();
    await feed.clickAsync("nol-teamrun-reply-line .sent-toggle");

    expect([opened, closed, shown()]).toEqual([[1, 1], [0, 0], [1, 1]]);
  });

  it("shows a reply that ends empty under a message with a note opened while the reply still ran, until the message is closed", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, true)
      .fromWithNote("Bob", "Ready.", "Bob's message was cut.", 2).replyWith([SampleData.detail(0, DetailKind.Text, "One moment.")], 3, MessageStatus.Running);
    await feed.openAsync();
    await feed.clickAsync("nol-teamrun-reply-line .sent-toggle");
    await feed.putAsync(1, "m0", [SampleData.detail(0, DetailKind.Text, ".")], MessageStatus.Completed, 3);
    const ended = feed.messageIds();
    await feed.clickAsync("nol-teamrun-reply-line .sent-toggle");

    expect([ended, feed.messageIds()]).toEqual([["m1"], []]);
  });

  it("opens an empty reply to a message with a note with the message and with the thought it had, with only the last text shown", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, true)
      .fromWithNote("Bob", "Ready.", "Bob's message was cut.", 2).thought(".", 3);
    await feed.openAsync();
    await feed.clickAsync("nol-teamrun-reply-line .sent-toggle");
    await Wait.until(() => expect(feed.messageIds()).toEqual(["m1"]));
    const label = feed.shownTexts("nol-teamrun-history-message .activity-toggle .activity-text");
    await feed.clickAsync("nol-teamrun-history-message .activity-toggle");

    await Wait.until(() => expect(feed.shownTexts("nol-teamrun-history-message .run-note")).toEqual(["Nothing to answer here."]), MarkdownWait.coldImport);
    expect([label.length, feed.lines()]).toEqual([1, []]);
  });

  it("sets the steps after an image still being made right under the steps before it while those are closed, and apart once they open", async () => {
    const image = new MessageDetail(1, DetailKind.Note, "Generated image: not saved",
      { itemType: "imageGeneration", status: "inProgress", savedPath: null, imageData: null, mediaType: null }, SampleData.timestamp);
    const test = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash" }, SampleData.timestamp);
    const lint = new MessageDetail(2, DetailKind.Command, "> npm run lint", { tool: "Bash" }, SampleData.timestamp);
    const passed = SampleData.detail(3, DetailKind.Text, "Both pass.");
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .own("Draw it and test it.", 0).replyWith([test, image, lint, passed], 1, MessageStatus.Running);
    await feed.openAsync();
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    const closed = LineActions.gapBetween(feed, ".run-toggle");
    await feed.clickAsync(".run-toggle");
    await feed.view.settleAsync();

    expect(feed.all(".run-toggle").map(t => t.getAttribute("aria-expanded"))).toEqual(["true", "false"]);
    expect(closed).toBeCloseTo(rem / 4, 1);
    expect(LineActions.gapBetween(feed, ".run-toggle")).toBeGreaterThan(rem);
  });
});
