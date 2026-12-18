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
  it("sets the steps after an image still being made right under the steps before it while those are closed, and apart once they open", async () => {
    const image = new MessageDetail(1, DetailKind.Note, "Generated image: not saved",
      { itemType: "imageGeneration", status: "inProgress", savedPath: null, imageData: null, mediaType: null }, SampleData.timestamp);
    feed = new OtherChatsFeed().own("Draw it and test it.", 0).replyWith([new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash" }, SampleData.timestamp),
      image, new MessageDetail(2, DetailKind.Command, "> npm run lint", { tool: "Bash" }, SampleData.timestamp), SampleData.detail(3, DetailKind.Text, "Both pass.")],
    1, MessageStatus.Running);
    await feed.openAsync();
    const gap = (): number => {
      const [first, second] = feed.all(".run-toggle").map(t => t.getBoundingClientRect());
      return Required.of(second).top - Required.of(first).bottom;
    };
    const closed = gap();
    await feed.clickAsync(".run-toggle");
    await feed.view.settleAsync();

    expect([feed.outline(), feed.all(".run-toggle").map(t => t.textContent?.trim()), feed.all(".nol-message-part-attached").length, closed, gap()]).toEqual([]);
  });
});
