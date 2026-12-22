/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BackgroundTask, BackgroundTaskStatus, DetailKind, MessageStatus, MethodName } from "@noldova/teamrun.protocol";
import { page } from "vitest/browser";

import { Resources } from "../../src/resources";
import { DocsShot } from "../fixtures/docs-shot.fixture";
import { LineSteps } from "../fixtures/line-steps.fixture";
import { MarkdownWait } from "../fixtures/markdown-wait.fixture";
import { OrderedSteps } from "../fixtures/ordered-steps.fixture";
import { OtherChatsFeed } from "../fixtures/other-chats-feed.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { SendSteps } from "../fixtures/send-steps.fixture";
import { Wait } from "../fixtures/wait.fixture";

describe("the messages page's docs shot of messages from and to other chats in groups and a check", () => {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  let feed: OtherChatsFeed;

  beforeEach(() => DocsShot.showColumn());

  afterEach(async () => {
    DocsShot.hideColumn();
    feed.release();
    await page.viewport(viewportWidth, viewportHeight);
  });

  it("shows three messages, the answered one too, and what a reply to one sent folded into one line above the answer, and an empty reply's line with its check, in light and dark", async () => {
    feed = new OtherChatsFeed("480px", "Trail notes").from("Bob", "The Ridge loop is closed until Friday.", 2)
      .replyWith(SendSteps.sent(0, "Dan", OtherChatsFeed.at(2)), 2)
      .from("Carol", "Car park B opens at seven.", 3).from("Alice", "Is the lake detour marked?", 3)
      .replyWith([...SendSteps.sent(0, "Bob", OtherChatsFeed.at(3)), ...SendSteps.sent(2, "Carol", OtherChatsFeed.at(3)),
        SampleData.detail(4, DetailKind.Text, "Yes, the lake detour is marked from the north car park.")], 3)
      .from("Bob", "Thanks, that's all for today.", 5).reply("", 5);
    feed.view.element().style.zoom = "2";
    await feed.openAsync();
    await feed.clickAsync(".activity-toggle");

    await Wait.until(() => expect(feed.rows()).toEqual(["3 messages from Bob, Carol, Alice · 1 sent · worked for 1s | 12:02–12:03 PM | check",
      "Lead | 12:03 PM | Yes, the lake detour is marked from the north car park.", "1 message from Bob | 12:05 PM | check"]), MarkdownWait.coldImport);
    await DocsShot.takeAsync("messages-grouped", Required.of(feed.all(".nol-virtual-list-rows")[0]));
  });

  it("shows what a reply to five messages does on their line, with its Stop, in light and dark", async () => {
    feed = new OtherChatsFeed("640px", "Trail notes").own("Check the release notes.", 0).reply("I'll check the release notes with Bob and Carol.", 0)
      .from("Bob", "I updated the links.", 2).from("Carol", "The screenshots are ready.", 2).replyWith(LineSteps.at(LineSteps.all, OtherChatsFeed.at(2)), 2)
      .from("Bob", "The Windows link is new.", 3).from("Carol", "The Mac link too.", 3).from("Bob", "Can you check them?", 3)
      .replyWith(LineSteps.at(LineSteps.ran.slice(0, 2), OtherChatsFeed.at(3)), 3, MessageStatus.Running);
    feed.view.element().style.zoom = "2";
    await feed.openAsync();

    await Wait.until(() => expect(feed.rows().at(-1)).toBe("5 messages from Bob, Carol · 1 sent · working for 1s | 12:02–12:03 PM"),
      MarkdownWait.coldImport);
    expect(feed.shownTexts(".work-live .work-words")).toEqual(["Running a command…"]);
    await DocsShot.takeAsync("messages-grouped-working", Required.of(feed.all(".nol-virtual-list-rows")[0]));
  });

  it("shows the one check of an open line whose replies were empty, with no row for them, in light and dark", async () => {
    feed = new OtherChatsFeed("480px", "Trail notes").set(Resources.emptyRepliesSetting, ["."]).from("Bob", "The Ridge loop is open again.", 2).reply(".", 2)
      .from("Carol", "Car park B is full.", 3).reply("", 3)
      .from("Alice", "The lake path is dry.", 4);
    Object.assign(feed.view.element().style, { zoom: "2", background: "var(--nol-panel)" });
    await feed.openAsync();
    await feed.clickAsync(".empty-reply");

    await Wait.until(() => expect(feed.lines()).toEqual(["3 messages from Bob, Carol, Alice · 12:02–12:04 PM", "12:02 PM | From Bob · The Ridge loop is open again.",
      "12:03 PM | From Carol · Car park B is full.", "12:04 PM | From Alice · The lake path is dry."]), MarkdownWait.coldImport);
    expect(feed.all(".empty-reply").map(t => t.getAttribute("aria-expanded"))).toEqual(["true"]);
    await DocsShot.takeAsync("messages-grouped-check", Required.of(feed.all(".nol-virtual-list-rows")[0]));
  });

  it("shows a working reply's line with Stop and then its running task at the end, in light and dark", async () => {
    await page.viewport(1600, viewportHeight);
    feed = new OtherChatsFeed("760px", "Trail notes").from("Bob", "The Windows link is new.", 3).from("Carol", "The Mac link too.", 3)
      .put(2, "m1", LineSteps.at(LineSteps.ran.slice(0, 2), OtherChatsFeed.at(3)), MessageStatus.Running, 3);
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([new BackgroundTask("b1", "c1", "m2", "claude", "npm run build",
      BackgroundTaskStatus.Running, null, SampleData.timestamp, null, "")]));
    feed.view.element().style.zoom = "2";
    await feed.openAsync();

    await Wait.until(() => expect(feed.shownTexts("nol-teamrun-work-line .nol-chip")).toEqual(["1 task running"]), MarkdownWait.coldImport);
    expect(feed.shownTexts(".work-live .work-words")).toEqual(["Running a command…"]);
    await DocsShot.takeAsync("messages-grouped-task", Required.of(feed.all(".nol-virtual-list-rows")[0]));
  });

  it("shows a name row's count of all its replies' running tasks over a working line with its own Stop, in light and dark", async () => {
    await page.viewport(1600, viewportHeight);
    feed = new OtherChatsFeed("760px", "Trail notes").own("Check the release notes.", 1).reply("I asked Bob, and the build runs meanwhile.", 1).from("Bob", "The Windows link is new.", 3)
      .put(3, "m2", LineSteps.at(LineSteps.ran.slice(0, 2), OtherChatsFeed.at(3)), MessageStatus.Running, 3);
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks(["m1", "m3"].map(t => new BackgroundTask(`b${t}`, "c1", t, "claude", "npm run build",
      BackgroundTaskStatus.Running, null, OtherChatsFeed.at(3), null, ""))));
    Object.assign(feed.view.element().style, { zoom: "2", background: "var(--nol-panel)" });
    await feed.openAsync();
    await feed.passAsync(5.5 * Resources.minuteMilliseconds);

    await Wait.until(() => expect(feed.shownTexts(".nol-message-header .nol-teamrun-running-tasks")).toEqual(["2 tasks running"]), MarkdownWait.coldImport);
    expect([feed.shownTexts(".work-live .work-words"), feed.shownTexts("nol-teamrun-work-line .nol-chip"), feed.all(".work-live .work-stop").length])
      .toEqual([["Running a command…"], [], 1]);
    await DocsShot.takeAsync("messages-grouped-name", Required.of(feed.all(".nol-virtual-list-rows")[0]));
  });

  it("shows whose work a line holds under another teammate's name, in light and dark", async () => {
    await page.viewport(1600, viewportHeight);
    feed = new OtherChatsFeed("640px", "Trail notes").own("Check the release notes.", 1).reply("The links work. I asked Bob about the pictures.", 1, "Ada")
      .from("Bob", "The pictures are new.", 2).replyWith(LineSteps.at(LineSteps.ran, OtherChatsFeed.at(2)), 2).lasted(40).reply("The notes are ready.", 3, "Ada");
    Object.assign(feed.view.element().style, { zoom: "2", background: "var(--nol-panel)" });
    await feed.openAsync();

    await Wait.until(() => expect(feed.shownTexts("nol-teamrun-work-line .work-worker")).toEqual(["Lead"]), MarkdownWait.coldImport);
    await DocsShot.takeAsync("messages-grouped-other", Required.of(feed.all(".nol-virtual-list-rows")[0]));
  });

  it("shows an open line with a working reply's steps between its texts and the running step last, in light and dark", async () => {
    feed = new OtherChatsFeed("560px", "Trail notes").from("Bob", "Are the trail links right?", 3)
      .put(1, "m0", [...OrderedSteps.worked, ...OrderedSteps.runs(8, "Mend the link", 10)], MessageStatus.Running, 3);
    Object.assign(feed.view.element().style, { zoom: "2", background: "var(--nol-panel)" });
    await feed.openAsync();
    await feed.passAsync(10.5 * Resources.minuteMilliseconds);
    await feed.clickAsync(".work-open");

    await Wait.until(() => expect(feed.all(".work-entry")).toHaveLength(6), MarkdownWait.coldImport);
    await DocsShot.takeAsync("messages-grouped-order", Required.of(feed.all(".nol-virtual-list-rows")[0]));
  });
});
