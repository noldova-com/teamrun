/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";
import { page } from "vitest/browser";

import { Resources } from "../../src/resources";
import { DocsShot } from "../fixtures/docs-shot.fixture";
import { MarkdownWait } from "../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../fixtures/other-chats-feed.fixture";
import { Required } from "../fixtures/required.fixture";
import { Wait } from "../fixtures/wait.fixture";

describe("the messages page's docs shots of one answer under a name, with only replies' last texts shown", () => {
  const at = OtherChatsFeed.at(0);
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  let feed: OtherChatsFeed;

  const command = (sequence: number, title: string): readonly MessageDetail[] => [
    new MessageDetail(sequence, DetailKind.Command, "> npm run check", { tool: "Bash", toolUseId: title, title }, at),
    new MessageDetail(sequence + 1, DetailKind.Note, "Passed.", { toolUseId: title, isError: false }, at)
  ];
  const text = (sequence: number, words: string): MessageDetail => new MessageDetail(sequence, DetailKind.Text, words, null, at);
  const woken = (name: string): MessageDetail => new MessageDetail(0, DetailKind.Note, "Woken when a command ended.",
    { source: "wakeReceived", wakeTask: { kind: "command", name, ending: "exited with code 0", text: "Passed." } }, at);

  beforeEach(async () => {
    await page.viewport(1200, 1300);
    DocsShot.showColumn();
    feed = new OtherChatsFeed("540px", "Release").set(Resources.showLastTextOnlySetting, true)
      .own("Get the release ready. Run the checks in the background.", 0)
      .put(1, "m0", [...command(0, "Start the checks"), text(2, "Three checks run in the background. I'll read each as it ends.")],
        MessageStatus.Completed, 0, "Builder")
      .put(2, "m1", [woken("Run the unit tests"), ...command(1, "Read the results"), text(3, "All 312 unit tests pass. Two checks still run.")],
        MessageStatus.Completed, 1, "Builder")
      .put(3, "m1", [woken("Check the links"), ...command(1, "Read the link report"), ...command(3, "Open the moved page"),
        text(5, "One link was old, so I fixed it.")], MessageStatus.Completed, 2, "Builder")
      .put(4, "m1", [woken("Build the package"), ...command(1, "List the package's files"),
        text(3, "The release is ready: the tests pass, the links work and the package is built.")], MessageStatus.Completed, 3, "Builder");
    feed.view.element().style.zoom = "2";
  });

  afterEach(async () => {
    DocsShot.hideColumn();
    feed.release();
    await page.viewport(viewportWidth, viewportHeight);
  });

  it("shows the last text alone under a name row that counts the background commands, then every row in its place once opened, in light and dark", async () => {
    await feed.openAsync();
    await Wait.until(() => expect(feed.shownTexts(".nol-markdown-view").join(" ")).toContain("The release is ready"), MarkdownWait.coldImport);
    expect(feed.shownTexts(".activity-toggle .name-text")).toEqual(["Worked for 4s · 3 background commands"]);
    await DocsShot.takeAsync("messages-last-text-closed", Required.of(feed.all(".nol-virtual-list-rows")[0]), true);

    await feed.clickAsync(".activity-toggle");
    expect(feed.shownTexts(".wake-toggle")).toHaveLength(3);
    await DocsShot.takeAsync("messages-last-text-opened", Required.of(feed.all(".nol-virtual-list-rows")[0]), true);
  });
});
