/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";
import { page } from "vitest/browser";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { MarkdownWait } from "../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../fixtures/other-chats-feed.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { WorkingGroup } from "../fixtures/working-group.fixture";
import { Resources } from "../../src/resources";

describe("the messages page's docs shots of the working line of replies under one name", () => {
  const checks = [
    { title: "Check the style", text: "The style check passed." }, { title: "Run the unit tests", text: "All 312 unit tests pass." },
    { title: "Check the docs' links", text: "The docs build has no broken links." }, { title: "Weigh the package", text: "The package is 4.2 MB, as before." }
  ];
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  let feed: OtherChatsFeed;

  beforeEach(async () => {
    await page.viewport(1200, 1300);
    DocsShot.showColumn();
  });

  afterEach(async () => {
    DocsShot.hideColumn();
    feed.release();
    await page.viewport(viewportWidth, viewportHeight);
  });

  function ran(title: string, minute: number): readonly MessageDetail[] {
    return [new MessageDetail(1, DetailKind.Command, "> npm run check", { tool: "Bash", toolUseId: title, title }, OtherChatsFeed.at(minute)),
      new MessageDetail(2, DetailKind.Note, "Passed.", { toolUseId: title, isError: false }, OtherChatsFeed.at(minute))];
  }

  function group(last: MessageStatus): OtherChatsFeed {
    const shown = new OtherChatsFeed("480px", "Release checks").set(Resources.showLastTextOnlySetting, false)
      .own("Run the release checks in the background and tell me as each one ends.", 0);
    checks.forEach(({ title, text }, index) => shown.put(index + 1, index === 0 ? "m0" : "m1",
      [WorkingGroup.woke, ...ran(title, index + 1), SampleData.detail(3, DetailKind.Text, text)], MessageStatus.Completed, index + 1));
    const started = new MessageDetail(0, DetailKind.Note, WorkingGroup.woke.text, { source: "wake" }, OtherChatsFeed.at(5));
    const building = ran("Build the package", 5);
    const ended = SampleData.detail(3, DetailKind.Text, "The build passed. Every check is done.");
    const details = last === MessageStatus.Completed ? [started, ...building, ended] : [started, ...building.slice(0, 1)];
    shown.put(5, "m1", details, last, 5);
    shown.view.element().style.zoom = "2";
    return shown;
  }

  it("shows the line under every text before the newest reply while it runs, in light and dark", async () => {
    feed = group(MessageStatus.Running);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(WorkingGroup.line)).toHaveLength(1), MarkdownWait.coldImport);
    await feed.scrollToEndAsync();

    await DocsShot.takeAsync("messages-working-line", Required.of(feed.all(".nol-virtual-list-rows")[0]));
  });

  it("shows each reply on its own row once every reply ended, with no line left, in light and dark", async () => {
    feed = group(MessageStatus.Completed);
    await feed.openAsync();
    await Wait.until(() => expect(feed.shownTexts(".nol-markdown-view").join(" ")).toContain("The build passed. Every check is done."),
      MarkdownWait.coldImport);
    expect(feed.all(WorkingGroup.line)).toHaveLength(0);
    await feed.scrollToEndAsync();

    await DocsShot.takeAsync("messages-working-line-ended", Required.of(feed.all(".nol-virtual-list-rows")[0]));
  });
});
