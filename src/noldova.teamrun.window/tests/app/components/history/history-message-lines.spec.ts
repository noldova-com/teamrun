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
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent's replies, as their lines of work show", () => {
  let feed: OtherChatsFeed;

  afterEach(() => feed.release());

  it("lists an empty reply that ran no steps in the line its check opens, with no row of its own, with only the last text shown", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, true).from("Bob", "Ready.", 2).reply(".", 3);
    await feed.openAsync();
    await feed.clickAsync(".empty-reply");

    await Wait.until(() => expect(feed.lines()).toEqual(["1 message from Bob · 12:02 PM", "12:02 PM | From Bob · Ready.", "12:03 PM | Lead · Empty reply"]),
      MarkdownWait.coldImport);
    expect([feed.rows(), feed.messageIds()]).toEqual([["1 message from Bob | 12:02 PM | check"], []]);
  });

  it("opens an empty reply to a message with a note as a row under its check, with no line of work without steps, with only the last text shown", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, true)
      .fromWithNote("Bob", "Ready.", "Bob's message was cut.", 2).reply(".", 3);
    await feed.openAsync();
    const closed = feed.messageIds();
    await feed.clickAsync("nol-teamrun-reply-line .empty-reply");

    await Wait.until(() => expect(feed.messageIds()).toEqual(["m1"]));
    expect([closed, feed.all("nol-teamrun-history-message .activity-line").length]).toEqual([[], 0]);
    await feed.clickAsync("nol-teamrun-reply-line .empty-reply");
    expect(feed.messageIds()).toEqual([]);
  });

  it("opens an empty reply to a message with a note under its check with the thought it had, with only the last text shown", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, true)
      .fromWithNote("Bob", "Ready.", "Bob's message was cut.", 2).thought(".", 3);
    await feed.openAsync();
    await feed.clickAsync("nol-teamrun-reply-line .empty-reply");
    await Wait.until(() => expect(feed.messageIds()).toEqual(["m1"]));
    const label = feed.shownTexts("nol-teamrun-history-message .activity-toggle .activity-text");
    await feed.clickAsync("nol-teamrun-history-message .activity-toggle");
    await feed.clickAsync("nol-teamrun-history-message .run-toggle");

    await Wait.until(() => expect(feed.all("nol-teamrun-history-message")[0]?.textContent).toContain("Nothing to answer here."), MarkdownWait.coldImport);
    expect([label.length, feed.lines()]).toEqual([1, []]);
  });

  it("sets the steps after an image still being made right under the steps before it while those are closed, and apart once they open", async () => {
    const image = new MessageDetail(1, DetailKind.Note, "Generated image: not saved",
      { itemType: "imageGeneration", status: "inProgress", savedPath: null, imageData: null, mediaType: null }, SampleData.timestamp);
    const test = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash" }, SampleData.timestamp);
    const lint = new MessageDetail(2, DetailKind.Command, "> npm run lint", { tool: "Bash" }, SampleData.timestamp);
    const passed = SampleData.detail(3, DetailKind.Text, "Both pass.");
    feed = new OtherChatsFeed().own("Draw it and test it.", 0).replyWith([test, image, lint, passed], 1, MessageStatus.Running);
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
