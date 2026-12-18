/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent's replies, as their lines of work show", () => {
  let feed: OtherChatsFeed;

  afterEach(() => feed.release());

  it("opens an empty reply that ran no steps under its check with no line of work, with only the last text shown", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, true).from("Bob", "Ready.", 2).reply(".", 3);
    await feed.openAsync();
    await feed.clickAsync(".empty-reply");

    await Wait.until(() => expect(feed.rows()).toEqual(["1 message from Bob | 12:02 PM | check", "no name | no time | ."]), MarkdownWait.coldImport);
    expect(feed.all("nol-teamrun-history-message .activity-line")).toEqual([]);
  });
  it("sets the steps after a left-out empty text right under the steps before it while those are closed, and apart once they open", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).own("Go.", 0).taskWake("Started.", 1);
    const woken = Required.of(feed.messageAt(2).details[0]);
    feed.put(2, "m1", [woken, new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash" }, SampleData.timestamp),
      SampleData.detail(2, DetailKind.Text, "."), new MessageDetail(3, DetailKind.Command, "> npm run lint", { tool: "Bash" }, SampleData.timestamp)],
    MessageStatus.Completed, 1);
    await feed.openAsync();

    expect([feed.messageIds(), feed.outline(), feed.all(".empty-reply").length, feed.all(".run-toggle").map(t => t.textContent?.trim())]).toEqual([]);
  });
});
