/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind } from "@noldova/teamrun.protocol";
import { page } from "vitest/browser";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { MarkdownWait } from "../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../fixtures/other-chats-feed.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";

describe("the messages page's docs shots of background work that ended while a reply ran", () => {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const tasks = [
    { kind: "command", name: "Run the unit tests", ending: "exited with code 0", text: "312 passed\n0 failed" },
    { kind: "subAgent", name: "Check the links", ending: "ended as completed", text: "One link in the guide is old: it opens the **previous** release." },
    { kind: "command", name: "Build the package", ending: "exited with code 1", text: "Building the package\nThe changelog has no entry for this version." }
  ];
  let feed: OtherChatsFeed;

  beforeEach(async () => {
    await page.viewport(1200, 1300);
    DocsShot.showColumn();
    feed = new OtherChatsFeed("540px", "Release")
      .own("Get the release ready. Run the checks in the background.", 0)
      .replyWith([SampleData.detail(0, DetailKind.Text, "The tests, the link check and the build run in the background. I'll write the notes meanwhile.")], 1);
    Object.assign(feed.view.element().style, { zoom: "2", background: "var(--nol-panel)" });
  });

  afterEach(async () => {
    DocsShot.hideColumn();
    feed.release();
    await page.viewport(viewportWidth, viewportHeight);
  });

  const rows = (): HTMLElement => Required.of(feed.all(".nol-virtual-list-rows")[0]);

  it("shows one row for the three that ended above the answer to them, then a row for each, then the failed one's output, in light and dark", async () => {
    feed.tasksEnded(tasks, 2, "m1", [SampleData.detail(1, DetailKind.Text, "The tests pass. The build needs a changelog entry, so I'll add it and fix the old link.")]);
    await feed.openAsync();
    await Wait.until(() => expect(feed.shownTexts(".nol-markdown-view").join(" ")).toContain("The tests pass."), MarkdownWait.coldImport);
    await feed.clickAsync(".activity-toggle");
    await DocsShot.takeAsync("messages-notices-closed", rows(), true);

    await feed.clickAsync(".wake-toggle");
    expect(feed.shownTexts(".wake-task-text")).toHaveLength(3);
    await DocsShot.takeAsync("messages-notices-opened", rows(), true);

    await feed.clickAsync(".wake-task:nth-child(3) .wake-task-row");
    await Wait.until(() => expect(feed.shownTexts(".wake-task-body").join(" ")).toContain("The changelog has no entry"));
    await DocsShot.takeAsync("messages-notices-failed", rows(), true);
  });
});
