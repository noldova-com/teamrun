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

describe("the messages page's docs shots of a teammate's reminders", () => {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  let feed: OtherChatsFeed;

  beforeEach(async () => {
    await page.viewport(1200, 1300);
    DocsShot.showColumn();
    feed = new OtherChatsFeed("540px", "Release checks")
      .own("Look at the nightly runs again in five minutes.", 0)
      .replyWith([SampleData.detail(0, DetailKind.Text, "I set a reminder for five past twelve.")], 1)
      .reminded(5, 6, "Look at the nightly runs.", [SampleData.detail(1, DetailKind.Text, "All the nightly runs passed.")])
      .reminded(8, 9, "Look at the runs once more.", [], "its provider is turned off");
    Object.assign(feed.view.element().style, { zoom: "2", background: "var(--nol-panel)" });
  });

  afterEach(async () => {
    DocsShot.hideColumn();
    feed.release();
    await page.viewport(viewportWidth, viewportHeight);
  });

  it("shows a reminder that started a reply and one that didn't with their times, then with their own words, in light and dark", async () => {
    const rows = (): HTMLElement => Required.of(feed.all(".nol-virtual-list-rows")[0]);
    await feed.openAsync();
    await Wait.until(() => expect(feed.shownTexts(".nol-markdown-view").join(" ")).toContain("All the nightly runs passed."), MarkdownWait.coldImport);
    expect(rows().textContent).toContain("Reminder for 12:08 PM");
    await DocsShot.takeAsync("messages-reminders-closed", rows(), true);

    const closed = ":is(.activity-toggle, .wake-toggle, .work-open, .work-row)[aria-expanded='false']";
    while (feed.all(closed).length > 0)
      await feed.clickAsync(closed);
    expect(rows().textContent).toContain("Reminder for 12:05 PM");
    expect(rows().textContent).toContain("Look at the runs once more.");
    await DocsShot.takeAsync("messages-reminders-opened", rows(), true);
  });
});
