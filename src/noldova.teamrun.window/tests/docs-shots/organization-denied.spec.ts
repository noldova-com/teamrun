/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Approval, ApprovalKind, ApprovalRefusal, ApprovalStatus, MethodName } from "@noldova/teamrun.protocol";
import { page } from "vitest/browser";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { OtherChatsFeed } from "../fixtures/other-chats-feed.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";

describe("the organization messages page's docs shot of a command denied by TeamRun", () => {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  let feed: OtherChatsFeed;

  beforeEach(async () => {
    await page.viewport(1500, 1200);
    DocsShot.showColumn();
    feed = new OtherChatsFeed("42rem", "Release").own("Check the tests.", 0)
      .noted("wentAhead", "Bob waits for the person's answer.", 0, { chatId: "c2", messageId: "r9", teammateName: "Bob" });
    Object.assign(feed.view.element().style, { zoom: "2", background: "var(--nol-panel)" });
  });

  afterEach(async () => {
    DocsShot.hideColumn();
    feed.release();
    await page.viewport(viewportWidth, viewportHeight);
  });

  it("shows who denied the request and why the command could not run", async () => {
    const at = OtherChatsFeed.at(0);
    const request = new Approval("q1", "r9", ApprovalKind.Command, "commandExecution", "npm test", { command: "npm test", cwd: "/work/trails" },
      SampleData.approval.options, ApprovalStatus.Pending, null, at, null);
    const denied = request.withRefusal("no", at, ApprovalRefusal.Restricted);
    feed.context.answer(MethodName.ApprovalList, () => [denied.toJson()]);
    await feed.openAsync();
    await Wait.until(() => expect(feed.shownTexts("nol-teamrun-work-line .work-open .sent-toggle").join()).toContain("1 request denied"));
    await feed.clickAsync("nol-teamrun-work-line .work-open");
    await Wait.until(() => expect(feed.shownTexts(".nol-teamrun-answer-outcome")).toEqual(["· Denied by TeamRun"]));
    await feed.clickAsync(".nol-teamrun-answered .nol-teamrun-answer-toggle");
    await Wait.until(() => expect(feed.shownTexts("nol-teamrun-request-card").join()).toContain("TeamRun denied this request because the permission mode doesn't allow it."));
    await DocsShot.takeAsync("organization-denied", DocsShot.rowOf(Required.of(feed.all(".nol-teamrun-answer-outcome")[0])));
  });
});
