/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail } from "@noldova/teamrun.protocol";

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

  it("opens the steps of a joined reply that ran them and wrote nothing from the name of the reply before it, which ran none, with only the last text shown",
    async () => {
      const step = new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash" }, SampleData.timestamp);
      feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true).own("Check the tests.", 0).reply("I'll look once they end.", 1)
        .claudeWake("", 2, [step]);
      await feed.openAsync();
      expect([feed.messageIds(), feed.outline(), feed.all("nol-teamrun-history-message").map(t => `${String(t.getAttribute("data-message-id"))} ${t.className}`)]).toEqual([]);
      const toggle = Required.of(feed.all("[data-message-id=m1] .name-work .activity-toggle")[0]);
      toggle.click();

      await Wait.until(() => expect(Required.of(feed.all("[data-message-id=m1]")[0]).textContent).toContain("npm test"), MarkdownWait.coldImport);
    });
});
