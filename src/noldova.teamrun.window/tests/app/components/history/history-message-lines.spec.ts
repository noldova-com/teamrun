/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageSender } from "@noldova/teamrun.protocol";

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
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
  it("sets the steps after a text that went back to another chat right under the steps before it while those are closed, and apart once they open", async () => {
    const back = new MessageDetail(1, DetailKind.Text, "It's done.", { replyTo: new MessageSender("c2", null, "Alice").toJson() }, SampleData.timestamp);
    feed = new OtherChatsFeed().from("Alice", "Is it done?", 1).replyWith([new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash" }, SampleData.timestamp),
      back, new MessageDetail(2, DetailKind.Command, "> npm run lint", { tool: "Bash" }, SampleData.timestamp), SampleData.detail(3, DetailKind.Text, "Lint passed.")], 1);
    await feed.openAsync();

    expect([feed.messageIds(), feed.outline(), feed.all(".run-toggle").map(t => t.textContent?.trim()), feed.all(".nol-message-part-attached").length]).toEqual([]);
  });
});
